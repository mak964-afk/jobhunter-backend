const fs = require('fs');
const path = require('path');

const DB_FILE = path.join(__dirname, 'data', 'database.json');

// Убедимся, что директория существует
if (!fs.existsSync(path.dirname(DB_FILE))) {
  fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
}

// Начальные данные
const DEFAULT_DATA = {
  userProfile: {
    id: 'u1',
    name: 'Михаил Кузнецов',
    email: 'mikhail.kuznetsov@email.ru',
    phone: '+7 (999) 123-45-67',
    title: 'Senior Business / Systems Analyst | Solution Architect | Enterprise Architect',
    experience: '15+ лет',
    skills: [
      'UML', 'BPMN', 'ArchiMate', 'TOGAF',
      'SQL', 'PostgreSQL', 'Oracle',
      'REST API', 'gRPC', 'SOAP',
      'Kafka', 'RabbitMQ',
      'Kubernetes', 'Docker',
      'Microservices', 'Event-Driven Architecture',
      'Jira', 'Confluence', 'Enterprise Architect',
      'Postman', 'Swagger', 'OpenAPI',
      'Git', 'CI/CD',
      'Agile', 'Scrum', 'Kanban'
    ],
    cvUrl: 'https://docs.google.com/document/d/1ovd1y359ZULIE_D-A_fi41Mz9iec7xq5UVrm5ihYHDw/edit',
    linkedinUrl: 'https://linkedin.com/in/mikhail-kuznetsov',
    preferredLocations: ['Москва', 'Санкт-Петербург', 'удаленно'],
    salaryExpectation: { from: 400000, currency: '₽', period: 'month' },
    workFormat: ['remote', 'hybrid'],
    keywords: ['системный аналитик', 'бизнес аналитик', 'архитектор', 'solution architect']
  },
  vacancies: [],
  activities: [],
  interviews: [],
  templates: [
    {
      id: 't1',
      name: 'Стандартное (архитектор)',
      subject: 'Отклик на {{position}}',
      body: `Здравствуйте!

Увидел вакансию {{position}} в {{company}}. Контекст понятен — проектирование и развитие архитектуры решений.

Мой подход к архитектуре:

• Стартую с проверенных паттернов и быстрого формирования рабочей конфигурации
• Запускаю решение без избыточной архитектуры, но с заделом на масштабирование
• Глубина проработки зависит от масштаба задачи

Что получает команда:

• Работающее решение в сжатые сроки
• Документацию, которую можно использовать
• Архитектуру, которую можно развивать без переделок

Последние проекты — ЛАНИТ, Астрономический научный центр, К-технологии.

Готов обсудить детали на созвоне.

Михаил Кузнецов`,
      type: 'cover_letter',
      isDefault: true
    },
    {
      id: 't2',
      name: 'Стандартное (аналитик)',
      subject: 'Отклик на {{position}}',
      body: `Здравствуйте!

Откликаюсь на позицию {{position}} в {{company}}.

Работал с похожими задачами в ЛАНИТ, Астрономическом научном центре, К-технологиях. Обычно начинаю с быстрого погружения в контекст и формирования первой версии требований, которую можно обсудить с командой.

Использовал в проектах: {{skills}}.

Методика работы — итеративная: запускаем рабочую версию быстро, затем углубляем детализацию по мере необходимости.

Готов к обсуждению деталей.

Михаил Кузнецов`,
      type: 'cover_letter',
      isDefault: false
    },
    {
      id: 't3',
      name: 'Follow-up',
      subject: 'Re: {{position}}',
      body: `Здравствуйте!

Хотел уточнить статус рассмотрения моей кандидатуры на позицию {{position}}.

Остаюсь на связи.

Михаил Кузнецов`,
      type: 'follow_up',
      isDefault: false
    }
  ]
};

class Database {
  constructor() {
    this.data = this.load();
  }

  load() {
    try {
      if (fs.existsSync(DB_FILE)) {
        const content = fs.readFileSync(DB_FILE, 'utf8');
        return JSON.parse(content);
      }
    } catch (error) {
      console.error('Error loading database:', error);
    }
    return { ...DEFAULT_DATA };
  }

  save() {
    try {
      fs.writeFileSync(DB_FILE, JSON.stringify(this.data, null, 2));
    } catch (error) {
      console.error('Error saving database:', error);
    }
  }

  // ====== USER PROFILE ======
  getUserProfile() {
    return this.data.userProfile;
  }

  updateUserProfile(updates) {
    this.data.userProfile = { ...this.data.userProfile, ...updates };
    this.save();
    return this.data.userProfile;
  }

  // ====== VACANCIES ======
  getVacancies() {
    return this.data.vacancies;
  }

  getVacancyById(id) {
    return this.data.vacancies.find(v => v.id === id);
  }

  getVacancyBySourceId(sourceId) {
    return this.data.vacancies.find(v => v.sourceId === sourceId);
  }

  addVacancy(vacancy) {
    const newVacancy = {
      ...vacancy,
      id: vacancy.id || `v-${Date.now()}`,
      foundAt: new Date().toISOString()
    };
    this.data.vacancies.push(newVacancy);
    this.save();
    return newVacancy;
  }

  updateVacancy(id, updates) {
    const index = this.data.vacancies.findIndex(v => v.id === id);
    if (index === -1) return null;
    
    this.data.vacancies[index] = { 
      ...this.data.vacancies[index], 
      ...updates 
    };
    this.save();
    return this.data.vacancies[index];
  }

  deleteVacancy(id) {
    const index = this.data.vacancies.findIndex(v => v.id === id);
    if (index === -1) return false;
    
    this.data.vacancies.splice(index, 1);
    this.save();
    return true;
  }

  // ====== ACTIVITIES ======
  getActivities() {
    return this.data.activities.sort((a, b) => 
      new Date(b.timestamp) - new Date(a.timestamp)
    );
  }

  addActivity(activity) {
    const newActivity = {
      ...activity,
      id: activity.id || `act-${Date.now()}`,
      timestamp: new Date().toISOString()
    };
    this.data.activities.push(newActivity);
    this.save();
    return newActivity;
  }

  // ====== INTERVIEWS ======
  getInterviews() {
    return this.data.interviews;
  }

  addInterview(interview) {
    const newInterview = {
      ...interview,
      id: interview.id || `i-${Date.now()}`
    };
    this.data.interviews.push(newInterview);
    this.save();
    return newInterview;
  }

  updateInterview(id, updates) {
    const index = this.data.interviews.findIndex(i => i.id === id);
    if (index === -1) return null;
    
    this.data.interviews[index] = { 
      ...this.data.interviews[index], 
      ...updates 
    };
    this.save();
    return this.data.interviews[index];
  }

  // ====== TEMPLATES ======
  getTemplates() {
    return this.data.templates;
  }

  addTemplate(template) {
    const newTemplate = {
      ...template,
      id: template.id || `t-${Date.now()}`
    };
    this.data.templates.push(newTemplate);
    this.save();
    return newTemplate;
  }

  updateTemplate(id, updates) {
    const index = this.data.templates.findIndex(t => t.id === id);
    if (index === -1) return null;
    
    this.data.templates[index] = { 
      ...this.data.templates[index], 
      ...updates 
    };
    this.save();
    return this.data.templates[index];
  }

  deleteTemplate(id) {
    const index = this.data.templates.findIndex(t => t.id === id);
    if (index === -1) return false;
    
    this.data.templates.splice(index, 1);
    this.save();
    return true;
  }
}

module.exports = new Database();
