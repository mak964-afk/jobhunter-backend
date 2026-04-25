/**
 * Сервис генерации сопроводительных писем
 * Реализует логику из промпта Михаила Кузнецова
 */

const STOP_CONDITIONS = {
  OFFICE_ONLY: 'офис или гибрид без удаленки',
  ENGLISH_REQUIRED: 'обязательный разговорный английский',
  EMPLOYER_EQUIPMENT: 'работа только на технике работодателя',
  RELOCATION: 'релокация',
  ONE_C_MAIN: '1С как основная платформа',
  UNPAID: 'зарплата ниже ожидаемой',
};

class CoverLetterService {
  /**
   * Генерация сопроводительного письма
   */
  generate(vacancy, userProfile) {
    // Анализируем вакансию
    const analysis = this.analyzeVacancy(vacancy, userProfile);

    // Проверяем стоп-условия
    if (analysis.stopConditions.length > 0) {
      return {
        shouldWrite: false,
        reason: `Михаил, письмо не пишу, потому что в вакансии есть стоп-условие: ${analysis.stopConditions.join(', ')}`,
        analysis
      };
    }

    // Генерируем письмо
    const letter = this.generateLetter(vacancy, userProfile, analysis);

    return {
      shouldWrite: true,
      letter,
      analysis
    };
  }

  /**
   * Анализ вакансии
   */
  analyzeVacancy(vacancy, userProfile) {
    const analysis = {
      roleType: this.detectRoleType(vacancy),
      workFormat: vacancy.workFormat || 'unknown',
      englishRequired: this.detectEnglishRequirement(vacancy),
      oneCMainPlatform: this.detectOneCPlatform(vacancy),
      stopConditions: [],
      relevanceScore: 0
    };

    // Проверка стоп-условий
    if (analysis.workFormat === 'office') {
      analysis.stopConditions.push(STOP_CONDITIONS.OFFICE_ONLY);
    }

    if (analysis.englishRequired) {
      analysis.stopConditions.push(STOP_CONDITIONS.ENGLISH_REQUIRED);
    }

    if (analysis.oneCMainPlatform) {
      analysis.stopConditions.push(STOP_CONDITIONS.ONE_C_MAIN);
    }

    // Проверка зарплаты
    if (vacancy.salary?.to && userProfile.salaryExpectation?.from) {
      if (vacancy.salary.to < userProfile.salaryExpectation.from) {
        analysis.stopConditions.push(STOP_CONDITIONS.UNPAID);
      }
    }

    // Расчет релевантности
    analysis.relevanceScore = this.calculateRelevance(vacancy, userProfile, analysis);

    return analysis;
  }

  /**
   * Определение типа роли
   */
  detectRoleType(vacancy) {
    const title = (vacancy.title || '').toLowerCase();
    const description = (vacancy.description || '').toLowerCase();
    const requirements = (vacancy.requirements || []).join(' ').toLowerCase();
    const fullText = `${title} ${description} ${requirements}`;

    const architectKeywords = [
      'архитектор', 'architect', 'архитектурные решения',
      'проектирование интеграций', 'архитектура сервисов',
      'ответственность за архитектуру', 'solution architect',
      'enterprise architect'
    ];

    const analystKeywords = [
      'аналитик', 'analyst', 'системный анализ',
      'бизнес-анализ', 'сбор требований'
    ];

    const hasArchitect = architectKeywords.some(kw => fullText.includes(kw));
    const hasAnalyst = analystKeywords.some(kw => fullText.includes(kw));

    if (hasArchitect && hasAnalyst) return 'hybrid';
    if (hasArchitect) return 'architect';
    if (hasAnalyst) return 'analyst';
    return 'unknown';
  }

  /**
   * Проверка требований к английскому
   */
  detectEnglishRequirement(vacancy) {
    const text = `${vacancy.title} ${vacancy.description} ${(vacancy.requirements || []).join(' ')}`.toLowerCase();

    const englishKeywords = [
      'разговорный английский',
      'fluent english',
      'advanced english',
      'english speaking',
      'митинги на английском',
      'english meetings',
      'upper-intermediate',
      'c1',
      'b2+',
      'свободный английский'
    ];

    return englishKeywords.some(kw => text.includes(kw));
  }

  /**
   * Проверка на 1С как основную платформу
   */
  detectOneCPlatform(vacancy) {
    const text = `${vacancy.title} ${vacancy.description} ${(vacancy.requirements || []).join(' ')}`.toLowerCase();

    // Если 1С только для интеграций - это ок
    if (text.includes('интеграция с 1с') || text.includes('интеграции 1с')) {
      return false;
    }

    // Если 1С как основная платформа
    const oneCMainKeywords = [
      'разработка в 1с',
      '1с разработчик',
      '1с программист',
      'основная платформа 1с',
      '1с как основная',
      'только 1с',
      '1с предприятие'
    ];

    return oneCMainKeywords.some(kw => text.includes(kw));
  }

  /**
   * Расчет релевантности
   */
  calculateRelevance(vacancy, userProfile, analysis) {
    let score = 50;

    // +20 за соответствие типу роли
    if (analysis.roleType !== 'unknown') {
      score += 20;
    }

    // +15 за удаленку
    if (analysis.workFormat === 'remote') {
      score += 15;
    }

    // +10 за гибрид
    if (analysis.workFormat === 'hybrid') {
      score += 10;
    }

    // +15 за соответствие зарплаты
    if (!analysis.stopConditions.includes(STOP_CONDITIONS.UNPAID)) {
      score += 15;
    }

    // Проверка навыков
    const userSkills = (userProfile.skills || []).map(s => s.toLowerCase());
    const vacancyStack = (vacancy.stack || []).map(s => s.toLowerCase());

    const matchedSkills = vacancyStack.filter(vs =>
      userSkills.some(us => vs.includes(us) || us.includes(vs))
    );

    if (vacancyStack.length > 0) {
      const skillMatchRate = matchedSkills.length / vacancyStack.length;
      score += Math.round(skillMatchRate * 20);
    }

    return Math.min(100, Math.max(0, score));
  }

  /**
   * Генерация письма
   */
  generateLetter(vacancy, userProfile, analysis) {
    const greeting = 'Здравствуйте!';

    if (analysis.roleType === 'architect') {
      return this.generateArchitectLetter(vacancy, greeting, userProfile);
    } else {
      return this.generateAnalystLetter(vacancy, greeting, userProfile);
    }
  }

  /**
   * Генерация письма для архитектурной позиции
   */
  generateArchitectLetter(vacancy, greeting, userProfile) {
    const subject = `Отклик на ${vacancy.title}`;

    const body = `${greeting}

Увидел вакансию ${vacancy.title} в ${vacancy.company}. Контекст понятен — проектирование и развитие архитектуры решений.

Мой подход к архитектуре:

• Стартую с проверенных паттернов и быстрого формирования рабочей конфигурации
• Запускаю решение без избыточной архитектуры, но с заделом на масштабирование
• Глубина проработки зависит от масштаба задачи — не делаю enterprise-архитектуру для небольших проектов

Что получает команда:

• Работающее решение в сжатые сроки
• Документацию, которую можно использовать
• Архитектуру, которую можно развивать без переделок

Последние проекты — ЛАНИТ, Астрономический научный центр, К-технологии.

Готов обсудить детали на созвоне.

${userProfile.name}`;

    return { subject, body };
  }

  /**
   * Генерация письма для аналитической позиции
   */
  generateAnalystLetter(vacancy, greeting, userProfile) {
    const subject = `Отклик на ${vacancy.title}`;

    const relevantSkills = this.getRelevantSkills(vacancy, userProfile);

    const body = `${greeting}

Откликаюсь на позицию ${vacancy.title} в ${vacancy.company}.

Работал с похожими задачами в ЛАНИТ, Астрономическом научном центре, К-технологиях. Обычно начинаю с быстрого погружения в контекст и формирования первой версии требований, которую можно обсудить с командой.

Использовал в проектах: ${relevantSkills}.

Методика работы — итеративная: запускаем рабочую версию быстро, затем углубляем детализацию по мере необходимости. Глубина проработки зависит от масштаба задачи.

Готов к обсуждению деталей.

${userProfile.name}`;

    return { subject, body };
  }

  /**
   * Получение релевантных навыков
   */
  getRelevantSkills(vacancy, userProfile) {
    const userSkills = userProfile.skills || [];
    const vacancyStack = vacancy.stack || [];

    const relevantSkills = userSkills.filter(skill => {
      const skillLower = skill.toLowerCase();
      const vacancyText = `${vacancy.description} ${vacancy.requirements.join(' ')}`.toLowerCase();
      return vacancyText.includes(skillLower);
    });

    if (relevantSkills.length > 0) {
      return relevantSkills.slice(0, 5).join(', ');
    }

    return userSkills.slice(0, 5).join(', ');
  }
}

module.exports = new CoverLetterService();
