const axios = require('axios');

class ParserService {
  /**
   * Парсинг вакансии с HH
   */
  async parseHH(url) {
    // Извлекаем ID вакансии из URL
    const match = url.match(/vacancy\/(\d+)/);
    if (!match) {
      throw new Error('Invalid HH URL');
    }

    const vacancyId = match[1];
    
    // Используем HH API для получения деталей
    const hhApiService = require('./hhApi');
    return await hhApiService.getVacancyDetails(vacancyId);
  }

  /**
   * Парсинг вакансии с LinkedIn (заглушка - требует авторизации)
   */
  async parseLinkedIn(url) {
    // LinkedIn требует авторизации для доступа к вакансиям
    // В реальном проекте нужно использовать LinkedIn API с OAuth
    
    // Пока возвращаем заглушку
    return {
      id: `li-${Date.now()}`,
      title: 'LinkedIn Vacancy (Manual)',
      company: 'Unknown',
      location: 'Unknown',
      workFormat: 'remote',
      description: 'Please fill in details manually',
      requirements: [],
      responsibilities: [],
      stack: [],
      source: 'linkedin',
      sourceUrl: url,
      sourceId: `li-${Date.now()}`,
      status: 'new',
      relevanceScore: 0,
      foundAt: new Date().toISOString(),
      notes: '',
      coverLetter: null
    };
  }

  /**
   * Generic парсер для любых URL
   */
  async parseGeneric(url) {
    try {
      // Пытаемся получить страницу
      const response = await axios.get(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        },
        timeout: 10000
      });

      const html = response.data;

      // Пытаемся извлечь базовую информацию из Open Graph или meta-тегов
      const title = this.extractMeta(html, 'og:title') || 
                    this.extractTitle(html) || 
                    'Unknown Position';

      const description = this.extractMeta(html, 'og:description') || 
                          this.extractMeta(html, 'description') || 
                          '';

      const company = this.extractCompanyFromTitle(title) || 'Unknown';

      return {
        id: `web-${Date.now()}`,
        title: title.slice(0, 100),
        company,
        location: 'Unknown',
        workFormat: 'remote',
        description: description.slice(0, 500),
        requirements: [],
        responsibilities: [],
        stack: [],
        source: 'direct',
        sourceUrl: url,
        sourceId: `web-${Date.now()}`,
        status: 'new',
        relevanceScore: 0,
        foundAt: new Date().toISOString(),
        notes: 'Parsed from URL - please verify details',
        coverLetter: null
      };
    } catch (error) {
      console.error('Parse error:', error.message);
      
      // Если не удалось спарсить, создаем пустую вакансию для ручного заполнения
      return {
        id: `web-${Date.now()}`,
        title: 'New Vacancy (Manual Entry)',
        company: 'Unknown',
        location: 'Unknown',
        workFormat: 'remote',
        description: `URL: ${url}`,
        requirements: [],
        responsibilities: [],
        stack: [],
        source: 'direct',
        sourceUrl: url,
        sourceId: `web-${Date.now()}`,
        status: 'new',
        relevanceScore: 0,
        foundAt: new Date().toISOString(),
        notes: 'Please fill in vacancy details manually',
        coverLetter: null
      };
    }
  }

  /**
   * Извлечь meta-тег
   */
  extractMeta(html, property) {
    const regex = new RegExp(`<meta[^>]*property=["']${property}["'][^>]*content=["']([^"']*)["']`, 'i');
    const match = html.match(regex);
    return match ? match[1] : null;
  }

  /**
   * Извлечь title
   */
  extractTitle(html) {
    const match = html.match(/<title>([^<]*)<\/title>/i);
    return match ? match[1].trim() : null;
  }

  /**
   * Извлечь компанию из заголовка
   */
  extractCompanyFromTitle(title) {
    // Ищем паттерны типа "Company - Position" или "Position at Company"
    const patterns = [
      /at\s+([^\-|–]+)/i,
      /в\s+([^\-|–]+)/i,
      /^([^\-|–]+)\s*[-|–]/
    ];

    for (const pattern of patterns) {
      const match = title.match(pattern);
      if (match) {
        return match[1].trim();
      }
    }

    return null;
  }
}

module.exports = new ParserService();
