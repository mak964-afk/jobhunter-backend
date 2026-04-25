const express = require('express');
const cors = require('cors');
const cron = require('node-cron');
require('dotenv').config();

const directSearchService = require('./services/directSearch');
const parserService = require('./services/parser');
const coverLetterService = require('./services/coverLetter');
const db = require('./database');

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(cors());
app.use(express.json());

// ====== API ROUTES ======

// Health check
app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'ok', 
    timestamp: new Date().toISOString(),
    mode: 'direct-search-only',
    description: 'Ищем вакансии ТОЛЬКО на официальных сайтах компаний'
  });
});

// ====== VACANCIES ======

// Получить все вакансии
app.get('/api/vacancies', (req, res) => {
  const vacancies = db.getVacancies();
  res.json(vacancies);
});

// Получить вакансию по ID
app.get('/api/vacancies/:id', (req, res) => {
  const vacancy = db.getVacancyById(req.params.id);
  if (!vacancy) {
    return res.status(404).json({ error: 'Vacancy not found' });
  }
  res.json(vacancy);
});

// Обновить статус вакансии
app.patch('/api/vacancies/:id', (req, res) => {
  const { status, ...updates } = req.body;
  const vacancy = db.updateVacancy(req.params.id, { status, ...updates });
  if (!vacancy) {
    return res.status(404).json({ error: 'Vacancy not found' });
  }
  res.json(vacancy);
});

// Удалить вакансию
app.delete('/api/vacancies/:id', (req, res) => {
  const success = db.deleteVacancy(req.params.id);
  if (!success) {
    return res.status(404).json({ error: 'Vacancy not found' });
  }
  res.json({ success: true });
});

// ====== SEARCH - ПРЯМОЙ ПОИСК НА САЙТАХ КОМПАНИЙ ======

// Поиск вакансий на официальных сайтах компаний
app.post('/api/search', async (req, res) => {
  try {
    const { 
      keywords = ['системный аналитик', 'бизнес аналитик', 'архитектор'],
      maxCompanies = 20,
      maxResultsPerCompany = 3
    } = req.body;
    
    console.log('=== DIRECT SEARCH ON COMPANY WEBSITES ===');
    console.log('Keywords:', keywords);
    console.log('Max companies:', maxCompanies);
    
    const vacancies = await directSearchService.searchVacancies({
      keywords,
      maxCompanies,
      maxResultsPerCompany
    });

    // Сохраняем найденные вакансии
    const savedVacancies = [];
    const skippedVacancies = [];
    
    for (const vacancy of vacancies) {
      // Проверяем, есть ли уже такая вакансия
      const existing = db.getVacancyBySourceId(vacancy.sourceId);
      if (!existing) {
        const saved = db.addVacancy(vacancy);
        savedVacancies.push(saved);
        
        // Добавляем активность
        db.addActivity({
          type: 'found',
          vacancyId: saved.id,
          vacancyTitle: saved.title,
          company: saved.company,
          description: `Найдена на официальном сайте: ${saved.sourceUrl}`,
        });
      } else {
        skippedVacancies.push(vacancy);
      }
    }

    console.log(`Search completed: ${savedVacancies.length} new, ${skippedVacancies.length} duplicates`);

    res.json({
      found: vacancies.length,
      saved: savedVacancies.length,
      skipped: skippedVacancies.length,
      vacancies: savedVacancies,
      searchMethod: 'direct-company-websites',
      message: `Поиск выполнен на официальных сайтах компаний. Найдено ${savedVacancies.length} новых вакансий.`
    });
  } catch (error) {
    console.error('Search error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Legacy endpoint для HH (теперь редиректит на прямой поиск)
app.post('/api/search/hh', async (req, res) => {
  console.log('HH search requested - redirecting to direct search');
  
  try {
    const { keywords, salaryFrom } = req.body;
    
    // Используем прямой поиск вместо HH
    const searchKeywords = keywords ? 
      (Array.isArray(keywords) ? keywords : [keywords]) : 
      ['системный аналитик', 'бизнес аналитик', 'архитектор'];
    
    const vacancies = await directSearchService.searchVacancies({
      keywords: searchKeywords,
      maxCompanies: 15,
      maxResultsPerCompany: 2
    });

    // Сохраняем найденные вакансии
    const savedVacancies = [];
    
    for (const vacancy of vacancies) {
      const existing = db.getVacancyBySourceId(vacancy.sourceId);
      if (!existing) {
        const saved = db.addVacancy(vacancy);
        savedVacancies.push(saved);
        
        db.addActivity({
          type: 'found',
          vacancyId: saved.id,
          vacancyTitle: saved.title,
          company: saved.company,
          description: `Найдена на официальном сайте: ${saved.sourceUrl}`,
        });
      }
    }

    res.json({
      found: vacancies.length,
      saved: savedVacancies.length,
      vacancies: savedVacancies,
      note: 'Поиск выполнен на официальных сайтах компаний (без агрегаторов)'
    });
  } catch (error) {
    console.error('Search error:', error);
    res.status(500).json({ error: error.message });
  }
});

// ====== PARSER ======

// Добавить вакансию по URL
app.post('/api/parse', async (req, res) => {
  try {
    const { url } = req.body;
    
    if (!url) {
      return res.status(400).json({ error: 'URL is required' });
    }

    // Проверяем, что это не агрегатор
    if (directSearchService.isAggregator(url)) {
      return res.status(400).json({ 
        error: 'Это ссылка на агрегатор вакансий. Используйте только официальные сайты компаний.',
        aggregatorsBlocked: true
      });
    }

    console.log('Parsing URL:', url);
    
    // Определяем источник
    let vacancy;
    if (url.includes('hh.ru')) {
      return res.status(400).json({
        error: 'HH.ru заблокирован. Используйте официальные сайты компаний.',
        aggregatorsBlocked: true
      });
    } else {
      // Generic parser для официальных сайтов
      vacancy = await parserService.parseGeneric(url);
    }

    if (!vacancy) {
      return res.status(400).json({ error: 'Could not parse vacancy from URL' });
    }

    // Проверяем на дубликат
    const existing = db.getVacancyBySourceId(vacancy.sourceId);
    if (existing) {
      return res.json({ 
        message: 'Vacancy already exists', 
        vacancy: existing 
      });
    }

    const saved = db.addVacancy(vacancy);
    
    res.json({
      message: 'Vacancy added successfully',
      vacancy: saved
    });
  } catch (error) {
    console.error('Parse error:', error);
    res.status(500).json({ error: error.message });
  }
});

// ====== COVER LETTER ======

// Сгенерировать сопроводительное письмо
app.post('/api/cover-letter/:vacancyId', (req, res) => {
  try {
    const vacancy = db.getVacancyById(req.params.vacancyId);
    if (!vacancy) {
      return res.status(404).json({ error: 'Vacancy not found' });
    }

    const userProfile = db.getUserProfile();
    const result = coverLetterService.generate(vacancy, userProfile);

    res.json(result);
  } catch (error) {
    console.error('Cover letter error:', error);
    res.status(500).json({ error: error.message });
  }
});

// ====== USER PROFILE ======

// Получить профиль
app.get('/api/profile', (req, res) => {
  const profile = db.getUserProfile();
  res.json(profile);
});

// Обновить профиль
app.patch('/api/profile', (req, res) => {
  const profile = db.updateUserProfile(req.body);
  res.json(profile);
});

// ====== ACTIVITIES ======

// Получить активности
app.get('/api/activities', (req, res) => {
  const activities = db.getActivities();
  res.json(activities);
});

// Добавить активность
app.post('/api/activities', (req, res) => {
  const activity = db.addActivity(req.body);
  res.json(activity);
});

// ====== INTERVIEWS ======

// Получить интервью
app.get('/api/interviews', (req, res) => {
  const interviews = db.getInterviews();
  res.json(interviews);
});

// Добавить интервью
app.post('/api/interviews', (req, res) => {
  const interview = db.addInterview(req.body);
  res.json(interview);
});

// ====== COMPANY LIST ======

// Получить список компаний для поиска
app.get('/api/companies', (req, res) => {
  const companies = [
    { domain: 'sberbank.ru', name: 'Сбербанк', industry: 'Банк' },
    { domain: 't-bank.ru', name: 'Т-Банк (Тинькофф)', industry: 'Банк' },
    { domain: 'vtb.ru', name: 'ВТБ', industry: 'Банк' },
    { domain: 'alfabank.ru', name: 'Альфа-Банк', industry: 'Банк' },
    { domain: 'gazprombank.ru', name: 'Газпромбанк', industry: 'Банк' },
    { domain: 'mts.ru', name: 'МТС', industry: 'Телеком' },
    { domain: 'beeline.ru', name: 'Билайн', industry: 'Телеком' },
    { domain: 'tele2.ru', name: 'Tele2', industry: 'Телеком' },
    { domain: 'megafon.ru', name: 'МегаФон', industry: 'Телеком' },
    { domain: 'yandex.ru', name: 'Яндекс', industry: 'IT' },
    { domain: 'vk.company', name: 'VK', industry: 'IT' },
    { domain: 'ozon.ru', name: 'Ozon', industry: 'E-commerce' },
    { domain: 'gazprom.ru', name: 'Газпром', industry: 'Нефть и газ' },
    { domain: 'lukoil.ru', name: 'Лукойл', industry: 'Нефть и газ' },
    { domain: 'rosneft.ru', name: 'Роснефть', industry: 'Нефть и газ' },
    { domain: 'sibur.ru', name: 'СИБУР', industry: 'Нефтехимия' },
    { domain: 'nornickel.com', name: 'Норникель', industry: 'Металлургия' },
    { domain: 'severstal.com', name: 'Северсталь', industry: 'Металлургия' },
    { domain: 'x5.ru', name: 'X5 Retail Group', industry: 'Ритейл' },
    { domain: 'magnit.ru', name: 'Магнит', industry: 'Ритейл' },
    { domain: 'kaspersky.ru', name: 'Kaspersky', industry: 'IT' },
    { domain: 'epam.com', name: 'EPAM', industry: 'IT' },
    { domain: 'lanit.ru', name: 'ЛАНИТ', industry: 'IT' },
    { domain: 'ibs.ru', name: 'IBS', industry: 'IT' },
  ];
  
  res.json(companies);
});

// ====== CRON JOBS ======

// Автоматический поиск каждые 6 часов (только на официальных сайтах)
cron.schedule('0 */6 * * *', async () => {
  console.log('=== RUNNING SCHEDULED DIRECT SEARCH ===');
  console.log(new Date().toISOString());
  
  try {
    const profile = db.getUserProfile();
    const keywords = profile.keywords || ['системный аналитик', 'бизнес аналитик', 'архитектор'];
    
    const vacancies = await directSearchService.searchVacancies({
      keywords,
      maxCompanies: 10, // Ограничиваем для фонового поиска
      maxResultsPerCompany: 2
    });

    let savedCount = 0;
    for (const vacancy of vacancies) {
      const existing = db.getVacancyBySourceId(vacancy.sourceId);
      if (!existing) {
        db.addVacancy(vacancy);
        db.addActivity({
          type: 'found',
          vacancyId: vacancy.id,
          vacancyTitle: vacancy.title,
          company: vacancy.company,
          description: `Автопоиск: найдена на ${vacancy.sourceUrl}`,
        });
        savedCount++;
      }
    }
    
    console.log(`Scheduled search completed: ${savedCount} new vacancies saved`);
  } catch (error) {
    console.error('Scheduled search error:', error);
  }
});

// ====== START SERVER ======

app.listen(PORT, () => {
  console.log('╔════════════════════════════════════════════════════════╗');
  console.log('║     JobHunter AI - Backend Server Started             ║');
  console.log('║                                                        ║');
  console.log('║  Mode: DIRECT SEARCH ON COMPANY WEBSITES ONLY         ║');
  console.log('║  Aggregators (HH, SuperJob, etc.): BLOCKED            ║');
  console.log('║                                                        ║');
  console.log(`║  API URL: http://localhost:${PORT}/api                   ║`);
  console.log('╚════════════════════════════════════════════════════════╝');
});
