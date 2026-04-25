const axios = require('axios');

// Список крупных российских компаний для поиска
const TARGET_COMPANIES = [
  // Банки
  'sberbank.ru', 'tinkoff.ru', 'vtb.ru', 'alfabank.ru', 'raiffeisen.ru',
  'gazprombank.ru', 'rosbank.ru', 'psbank.ru', 'sovcombank.ru', 'otpbank.ru',
  'mtsbank.ru', 't-bank.ru',
  
  // Телеком
  'mts.ru', 'beeline.ru', 'tele2.ru', 'megafon.ru', 'rostelecom.ru',
  
  // Нефть и газ
  'gazprom.ru', 'lukoil.ru', 'rosneft.ru', 'surgutneftegas.ru', 'tatneft.ru',
  'transneft.ru', 'novatek.ru',
  
  // IT и технологии
  'yandex.ru', 'vk.company', 'avito.ru', 'ozon.ru', 'wildberries.ru',
  'kaspersky.ru', 'softline.ru', 'lanit.ru', 'ibs.ru', 'epam.com',
  
  // Ритейл
  'x5.ru', 'magnit.ru', 'auchan.ru', 'leroymerlin.ru', 'ikea.com',
  
  // Промышленность
  'sibur.ru', 'nornickel.com', 'severstal.com', 'evraz.com', 'nlmk.com',
  
  // Государственные
  'gosuslugi.ru', 'pfr.gov.ru', 'nalog.gov.ru',
  
  // Другие
  'aeroflot.ru', 'rzhd.ru', 'fesco.ru', 'sofina.ru',
];

// Ключевые слова для поиска
const SEARCH_KEYWORDS = [
  'системный аналитик',
  'бизнес аналитик', 
  'системный архитектор',
  'solution architect',
  'enterprise architect',
  'IT архитектор',
  'технологический архитектор',
];

// Фразы для поиска разделов карьеры
const CAREER_PATHS = [
  '/career', '/vacancy', '/vacancies', '/jobs', '/job',
  '/rabota', '/vakansii', '/kariera', '/work',
  '/about/career', '/company/career', '/hr', '/people',
];

class DirectSearchService {
  constructor() {
    this.searchCache = new Map();
    this.cacheTimeout = 30 * 60 * 1000; // 30 минут
  }

  /**
   * Поиск вакансий на официальных сайтах компаний
   */
  async searchVacancies(params = {}) {
    const {
      keywords = SEARCH_KEYWORDS,
      maxCompanies = 20,
      maxResultsPerCompany = 3
    } = params;

    const results = [];
    const companies = TARGET_COMPANIES.slice(0, maxCompanies);

    console.log(`Searching vacancies on ${companies.length} company websites...`);

    for (const domain of companies) {
      try {
        // Сначала ищем страницу карьеры
        const careerPage = await this.findCareerPage(domain);
        
        if (careerPage) {
          console.log(`Found career page for ${domain}: ${careerPage}`);
          
          // Пытаемся найти вакансии на странице карьеры
          const vacancies = await this.parseCareerPage(careerPage, domain, keywords);
          
          if (vacancies.length > 0) {
            results.push(...vacancies.slice(0, maxResultsPerCompany));
          } else {
            // Если не нашли на странице карьеры, ищем через поисковые запросы
            const searchResults = await this.searchByKeywords(domain, keywords);
            results.push(...searchResults.slice(0, maxResultsPerCompany));
          }
        } else {
          // Ищем через поисковые запросы
          const searchResults = await this.searchByKeywords(domain, keywords);
          results.push(...searchResults.slice(0, maxResultsPerCompany));
        }
      } catch (error) {
        console.error(`Error searching ${domain}:`, error.message);
      }
    }

    console.log(`Found ${results.length} vacancies on company websites`);
    return results;
  }

  /**
   * Поиск страницы карьеры на сайте компании
   */
  async findCareerPage(domain) {
    // Проверяем кэш
    const cacheKey = `career_${domain}`;
    if (this.searchCache.has(cacheKey)) {
      const cached = this.searchCache.get(cacheKey);
      if (Date.now() - cached.timestamp < this.cacheTimeout) {
        return cached.value;
      }
    }

    // Пробуем стандартные пути
    for (const path of CAREER_PATHS) {
      const urls = [
        `https://${domain}${path}`,
        `https://www.${domain}${path}`,
      ];

      for (const url of urls) {
        try {
          const response = await axios.head(url, {
            timeout: 5000,
            maxRedirects: 5,
            validateStatus: (status) => status < 400
          });

          if (response.status < 400) {
            this.searchCache.set(cacheKey, { value: url, timestamp: Date.now() });
            return url;
          }
        } catch (error) {
          // Игнорируем ошибки
        }
      }
    }

    // Если не нашли по стандартным путям, ищем через DuckDuckGo
    try {
      const searchUrl = `https://html.duckduckgo.com/html/?q=site:${domain}+карьера+OR+вакансии+OR+работа`;
      const response = await axios.get(searchUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        },
        timeout: 10000
      });

      const html = response.data;
      
      // Ищем ссылки на страницы карьеры
      const careerPatterns = [
        /href="(https?:\/\/[^"]*(?:career|vacancy|vacancies|jobs|rabota|vakansii|kariera)[^"]*)"/i,
        /href="(https?:\/\/[^"]*(?:карьера|вакансии|работа)[^"]*)"/i,
      ];

      for (const pattern of careerPatterns) {
        const match = html.match(pattern);
        if (match) {
          const url = match[1].replace(/&amp;/g, '&');
          this.searchCache.set(cacheKey, { value: url, timestamp: Date.now() });
          return url;
        }
      }
    } catch (error) {
      console.error(`DuckDuckGo search error for ${domain}:`, error.message);
    }

    this.searchCache.set(cacheKey, { value: null, timestamp: Date.now() });
    return null;
  }

  /**
   * Парсинг страницы карьеры
   */
  async parseCareerPage(url, domain, keywords) {
    try {
      const response = await axios.get(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        },
        timeout: 15000,
        maxRedirects: 5
      });

      const html = response.data.toLowerCase();
      const vacancies = [];

      // Ищем упоминания ключевых слов
      for (const keyword of keywords) {
        if (html.includes(keyword.toLowerCase())) {
          // Пытаемся извлечь информацию о вакансии
          const vacancy = this.extractVacancyInfo(html, url, domain, keyword);
          if (vacancy) {
            vacancies.push(vacancy);
          }
        }
      }

      return vacancies;
    } catch (error) {
      console.error(`Error parsing career page ${url}:`, error.message);
      return [];
    }
  }

  /**
   * Поиск по ключевым словам через DuckDuckGo
   */
  async searchByKeywords(domain, keywords) {
    const results = [];

    for (const keyword of keywords.slice(0, 3)) { // Ограничиваем количество ключевых слов
      try {
        const searchQuery = `site:${domain} "${keyword}"`;
        const searchUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(searchQuery)}`;
        
        const response = await axios.get(searchUrl, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
          },
          timeout: 10000
        });

        const html = response.data;
        
        // Извлекаем результаты поиска
        const resultPattern = /<a rel="nofollow" class="result__a" href="(https?:\/\/[^"]+)">([^<]+)<\/a>/g;
        let match;
        
        while ((match = resultPattern.exec(html)) !== null) {
          const link = match[1].replace(/&amp;/g, '&');
          const title = match[2].replace(/<[^>]+>/g, '');
          
          // Проверяем, что ссылка ведет на нужный домен
          if (link.includes(domain) && !this.isAggregator(link)) {
            const vacancy = {
              id: `direct-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
              title: title.trim(),
              company: this.extractCompanyName(domain),
              location: 'Россия',
              workFormat: 'remote',
              description: `Вакансия найдена на официальном сайте компании: ${title}`,
              requirements: [],
              responsibilities: [],
              stack: this.extractTechStack(title),
              source: 'direct',
              sourceUrl: link,
              sourceId: `direct-${Buffer.from(link).toString('base64').slice(0, 20)}`,
              status: 'new',
              relevanceScore: 70,
              foundAt: new Date().toISOString(),
              notes: `Найдено на официальном сайте ${domain}`,
              coverLetter: null
            };
            
            results.push(vacancy);
          }
        }
      } catch (error) {
        console.error(`Search error for ${keyword} on ${domain}:`, error.message);
      }
    }

    return results;
  }

  /**
   * Извлечение информации о вакансии из HTML
   */
  extractVacancyInfo(html, pageUrl, domain, keyword) {
    // Ищем заголовок вакансии
    const titlePatterns = [
      new RegExp(`(<h[1-6][^>]*>[^<]*${keyword}[^<]*<\/h[1-6]>)`, 'i'),
      new RegExp(`(<a[^>]*>[^<]*${keyword}[^<]*<\/a>)`, 'i'),
      new RegExp(`(<div[^>]*>[^<]*${keyword}[^<]*<\/div>)`, 'i'),
    ];

    let title = keyword;
    for (const pattern of titlePatterns) {
      const match = html.match(pattern);
      if (match) {
        title = match[1].replace(/<[^>]+>/g, '').trim();
        break;
      }
    }

    // Ограничиваем длину заголовка
    title = title.slice(0, 100);

    return {
      id: `direct-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      title: title,
      company: this.extractCompanyName(domain),
      location: 'Россия',
      workFormat: 'remote',
      description: `Вакансия ${keyword} найдена на странице карьеры компании`,
      requirements: [],
      responsibilities: [],
      stack: this.extractTechStack(title + ' ' + keyword),
      source: 'direct',
      sourceUrl: pageUrl,
      sourceId: `direct-${Buffer.from(pageUrl).toString('base64').slice(0, 20)}`,
      status: 'new',
      relevanceScore: 75,
      foundAt: new Date().toISOString(),
      notes: `Найдено на странице карьеры ${domain}`,
      coverLetter: null
    };
  }

  /**
   * Извлечение названия компании из домена
   */
  extractCompanyName(domain) {
    const names = {
      'sberbank.ru': 'Сбербанк',
      'tinkoff.ru': 'Тинькофф',
      't-bank.ru': 'Т-Банк',
      'vtb.ru': 'ВТБ',
      'alfabank.ru': 'Альфа-Банк',
      'gazprombank.ru': 'Газпромбанк',
      'mts.ru': 'МТС',
      'beeline.ru': 'Билайн',
      'tele2.ru': 'Tele2',
      'megafon.ru': 'МегаФон',
      'yandex.ru': 'Яндекс',
      'vk.company': 'VK',
      'ozon.ru': 'Ozon',
      'gazprom.ru': 'Газпром',
      'lukoil.ru': 'Лукойл',
      'rosneft.ru': 'Роснефть',
      'sibur.ru': 'СИБУР',
      'nornickel.com': 'Норникель',
      'severstal.com': 'Северсталь',
      'x5.ru': 'X5 Retail Group',
      'magnit.ru': 'Магнит',
      'kaspersky.ru': 'Kaspersky',
      'epam.com': 'EPAM',
      'lanit.ru': 'ЛАНИТ',
      'ibs.ru': 'IBS',
      'softline.ru': 'Softline',
    };

    return names[domain] || domain.replace(/^www\./, '').split('.')[0].toUpperCase();
  }

  /**
   * Извлечение технологического стека
   */
  extractTechStack(text) {
    const techKeywords = [
      'sql', 'postgresql', 'mysql', 'oracle',
      'rest', 'graphql', 'grpc', 'soap',
      'kafka', 'rabbitmq', 'redis',
      'docker', 'kubernetes',
      'aws', 'azure',
      'java', 'kotlin', 'python', 'go',
      'uml', 'bpmn', 'archimate',
      'jira', 'confluence',
      'microservices',
      'ci/cd',
    ];

    return techKeywords.filter(tech => text.toLowerCase().includes(tech.toLowerCase()));
  }

  /**
   * Проверка, является ли ссылка агрегатором
   */
  isAggregator(url) {
    const aggregators = [
      'hh.ru', 'headhunter',
      'superjob.ru', 'superjob',
      'rabota.ru', 'rabota',
      'avito.ru', 'avito',
      'linkedin.com', 'linkedin',
      'indeed.com', 'indeed',
      'glassdoor.com', 'glassdoor',
      'zarplata.ru',
      'joblab.ru',
      'careerist.ru',
      'trud.com',
    ];

    return aggregators.some(agg => url.toLowerCase().includes(agg));
  }

  /**
   * Очистка кэша
   */
  clearCache() {
    this.searchCache.clear();
  }
}

module.exports = new DirectSearchService();
