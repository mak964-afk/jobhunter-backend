const axios = require('axios');

const HH_API_BASE = 'https://api.hh.ru';

// User-Agent для API
const USER_AGENT = 'JobHunterAI/1.0 (mikhail.kuznetsov@email.ru)';

class HHApiService {
  constructor() {
    this.client = axios.create({
      baseURL: HH_API_BASE,
      headers: {
        'User-Agent': USER_AGENT
      }
    });
  }

  /**
   * Поиск вакансий
   */
  async searchVacancies(params = {}) {
    const {
      keywords = '',
      salaryFrom = 400000,
      experience = 'between3And6', // 3-6 лет
      schedule = 'remote', // удаленка
      area = 1, // Москва
      perPage = 20
    } = params;

    const searchParams = {
      text: keywords,
      area: area,
      salary: salaryFrom,
      only_with_salary: true,
      schedule: schedule,
      experience: experience,
      per_page: perPage,
      order_by: 'publication_time'
    };

    try {
      console.log('HH API Request:', searchParams);
      
      const response = await this.client.get('/vacancies', { params: searchParams });
      
      console.log(`Found ${response.data.items?.length || 0} vacancies`);

      // Получаем детали для каждой вакансии
      const vacancies = [];
      for (const item of response.data.items || []) {
        try {
          const detail = await this.getVacancyDetails(item.id);
          if (detail) {
            vacancies.push(detail);
          }
        } catch (err) {
          console.error(`Error fetching details for ${item.id}:`, err.message);
        }
      }

      return vacancies;
    } catch (error) {
      console.error('HH API Error:', error.response?.data || error.message);
      throw new Error(`HH API Error: ${error.response?.data?.description || error.message}`);
    }
  }

  /**
   * Получить детали вакансии
   */
  async getVacancyDetails(vacancyId) {
    try {
      const response = await this.client.get(`/vacancies/${vacancyId}`);
      const data = response.data;

      return this.transformVacancy(data);
    } catch (error) {
      console.error(`Error fetching vacancy ${vacancyId}:`, error.message);
      return null;
    }
  }

  /**
   * Трансформация данных вакансии из HH в наш формат
   */
  transformVacancy(data) {
    // Определяем формат работы
    let workFormat = 'office';
    if (data.schedule?.id === 'remote') workFormat = 'remote';
    else if (data.schedule?.id === 'flyInFlyOut' || data.schedule?.id === 'flexible') workFormat = 'hybrid';

    // Определяем уровень опыта
    let experienceLevel = 'middle';
    if (data.experience?.id === 'noExperience') experienceLevel = 'junior';
    else if (data.experience?.id === 'between1And3') experienceLevel = 'middle';
    else if (data.experience?.id === 'between3And6') experienceLevel = 'senior';
    else if (data.experience?.id === 'moreThan6') experienceLevel = 'lead';

    // Извлекаем требования из описания
    const requirements = this.extractRequirements(data.snippet?.requirement || '');
    const responsibilities = this.extractResponsibilities(data.snippet?.responsibility || '');

    // Извлекаем стек технологий
    const stack = this.extractTechStack(data.description || '', data.snippet?.requirement || '');

    return {
      id: `hh-${data.id}`,
      title: data.name,
      company: data.employer?.name || 'Unknown',
      companyLogo: data.employer?.logo_urls?.original || null,
      location: data.area?.name || 'Unknown',
      workFormat,
      salary: data.salary ? {
        from: data.salary.from,
        to: data.salary.to,
        currency: data.salary.currency === 'RUR' ? '₽' : data.salary.currency,
        period: 'month'
      } : null,
      description: this.cleanDescription(data.description || ''),
      requirements,
      responsibilities,
      stack,
      source: 'hh',
      sourceUrl: data.alternate_url,
      sourceId: `hh-${data.id}`,
      status: 'new',
      relevanceScore: 0,
      foundAt: new Date().toISOString(),
      appliedAt: null,
      lastContactAt: null,
      nextFollowUpAt: null,
      interviewDate: null,
      notes: '',
      experienceLevel,
      coverLetter: null
    };
  }

  /**
   * Извлечь требования из текста
   */
  extractRequirements(text) {
    if (!text) return [];
    
    // Разбиваем по точкам и чистим
    return text
      .split(/[.•\n]/)
      .map(s => s.trim())
      .filter(s => s.length > 10 && s.length < 200)
      .slice(0, 5);
  }

  /**
   * Извлечь обязанности из текста
   */
  extractResponsibilities(text) {
    if (!text) return [];
    
    return text
      .split(/[.•\n]/)
      .map(s => s.trim())
      .filter(s => s.length > 10 && s.length < 200)
      .slice(0, 5);
  }

  /**
   * Извлечь стек технологий
   */
  extractTechStack(description, requirements) {
    const text = `${description} ${requirements}`.toLowerCase();
    
    const techKeywords = [
      'sql', 'postgresql', 'mysql', 'oracle',
      'rest', 'graphql', 'grpc', 'soap',
      'kafka', 'rabbitmq', 'redis',
      'docker', 'kubernetes', 'jenkins', 'gitlab',
      'aws', 'azure', 'gcp',
      'java', 'kotlin', 'python', 'go', 'nodejs',
      'spring', 'hibernate',
      'uml', 'bpmn', 'archimate',
      'jira', 'confluence', 'git',
      'microservices', 'monolith',
      'ci/cd', 'devops'
    ];

    return techKeywords.filter(tech => text.includes(tech.toLowerCase()));
  }

  /**
   * Очистить описание от HTML
   */
  cleanDescription(html) {
    if (!html) return '';
    
    // Удаляем HTML теги
    return html
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 1000);
  }
}

module.exports = new HHApiService();
