import {
  Injectable,
  Logger,
  OnModuleInit,
  OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { MealType } from '@prisma/client';
import { format } from 'date-fns';
import { AiService } from '../ai/ai.service';
import { ChatService } from '../chat/chat.service';
import { PrismaService } from '../../prisma/prisma.service';

import * as fs from 'fs';
import * as path from 'path';

type SupportedLang = 'uz' | 'ru' | 'en';

// ─── Multi-Language Phrase Banks ────────────────────────────

const MORNING_PHRASES: Record<SupportedLang, string[]> = {
  uz: [
    'Xayrli tong! ☀️ Kunni bir stakan iliq suv va foydali nonushta bilan boshlang. Nima yedingiz? Rasmini yuboring, kaloriyasini hisoblab beraman! 🍳',
    'Assalomu alaykum! 🌅 Ertalabki nonushta — kun bo‘yi kuch va yaxshi kayfiyat manbai. Bugun likopchangizda nima bor? 🥑',
    'Tong muborak! ☕ Oqsilga boy nonushta kun davomida shirinlikka bo‘lgan ishtahani kamaytiradi. Nonushtangizni belgilab qo‘ying! 🥞',
    'Yangi kun — yangi natija! ✨ Kichik qadamlar katta o‘zgarishlarga olib keladi. Bugungi nonushtani CaloFit-ga kiriting! 📸',
    'Xayrli tong! 🥣 Suli bo‘tqasi, tuxum yoki tvorog — tanangizga energiya bering. Taom rasmini tashlang, 3 soniyada tahlil qilaman!',
    'Salom! 🌞 Bugun o‘zingizga g‘amxo‘rlik qilishni unutmang. Nonushta qilib bo‘lgan bo‘lsangiz, rasm yoki matn yuboring! 🥪',
    'Ertalabki quvvat! 💪 To‘yimli nonushta kechqurun ortiqcha ovqatlanishning oldini oladi. Bugungi menyuingiz qanday?',
    'Xayrli tong! 🌿 Har bir sog‘lom tong — maqsadingiz sari bir qadam. Nonushtangizni qayd etib qo‘yaylikmi? 😊',
    'Tonggi salom! 🍳 Kechagi natijangiz zo‘r bo‘ldi, bugun ham davom etamiz! Nonushtadan rasm kutyapman 📸',
    'Boshladik! 🚀 Bugun suv ichishni va nonushtani vaqtida qilishni unutmang. CaloFit har doim yoningizda 💚',
  ],
  ru: [
    'Доброе утро! ☀️ Начни день со стакана воды и вкусного завтрака. Что сегодня на тарелке? Присылай фото — всё посчитаю! 🍳',
    'С добрым утром! 🌅 Завтрак запускает обмен веществ и даёт энергию на весь день. Чем порадовала себя сегодня? 🥑',
    'Утренний привет! ☕ Белковый завтрак помогает не срываться на сладкое днём. Зафиксируй свой завтрак в CaloFit! 🥞',
    'Новый день — новый шаг к цели! ✨ Даже маленькие привычки дают большой результат. Покажи свой завтрак 📸',
    'Доброе утречко! 🥣 Яйца, каша или творог — выбери то, что даст силы. Отправь фото или напиши текстом! 🥪',
    'Привет! 🌞 Забота о себе начинается с утра. Если уже позавтракала — загляни в дневник, это займёт 5 секунд 💚',
    'Бодрого утра! 💪 Сытный и сбалансированный завтрак защищает от переедания вечером. Что у тебя сегодня вкусного?',
    'Доброе утро! 🌿 Каждое осознанное утро приближает тебя к фигуре мечты. Не забудь записать первый приём пищи 😊',
    'Свежего утра! 🥐 Не пропускай завтрак — организму нужно топливо. Жду фото твоей тарелки!',
    'Отличного старта дня! 🚀 Выпей воды и отметь завтрак в CaloFit — пусть серия дней без пропусков растёт 🔥',
  ],
  en: [
    'Good morning! ☀️ Start your day with a glass of water and a nourishing breakfast. Snap a photo and I’ll log it in seconds! 🍳',
    'Rise and shine! 🌅 A balanced breakfast fuels your metabolism and keeps cravings away. What’s on your plate today? 🥑',
    'Morning! ☕ Protein in the morning helps keep energy steady all day. Don’t forget to log your breakfast! 🥞',
    'New day, fresh progress! ✨ Small daily habits create big transformations. Share your breakfast photo 📸',
    'Good morning! 🥣 Eggs, oats, or yogurt — give your body quality fuel today. Send a photo or type your meal! 🥪',
    'Hello! 🌞 Self-care starts this morning. Already had breakfast? Log it in 5 seconds to keep your streak alive 🔥',
    'Happy morning! 💪 A solid breakfast prevents late-night cravings. What delicious meal did you start with?',
    'Good morning! 🌿 Every mindful meal brings you closer to your goal. Ready to log breakfast? 😊',
    'Fresh start! 🥐 Don’t skip morning fuel — your body will thank you later. Waiting for your plate photo!',
    'Have an amazing day! 🚀 Drink some water and log your first meal in CaloFit 💚',
  ],
};

const LUNCH_PHRASES: Record<SupportedLang, string[]> = {
  uz: [
    'Tushlik vaqti bo‘ldi! 🥗 Likopchangizda oqsil va sabzavotlar bo‘lishiga e’tibor bering. Rasm yuboring, hisoblab beraman! 📸',
    'Salom! 🍲 Kun o‘rtasida quvvatni tiklash vaqti. Bugun tushlikka nima tanovul qilyapsiz? 🥑',
    'Yoqimli ishtaha! 🍜 Tushlikni vaqtida qilish kechki ochlikni kamaytiradi. Taomingizni belgilab qo‘ying!',
    'Tushlik tanaffusi! ☀️ O‘zingizga 1 daqiqa ajrating va taom rasmini yuklang — kunlik balansingizni ko‘rib olasiz 📊',
    'Kunning eng muhim taomi — tushlik! 🍗 Go‘sht, baliq yoki dukkaklilar bilan sabzavotlar ajoyib tanlov. Nima yedingiz?',
    'Salom! 🥗 Tushlikdan oldin bir stakan suv ichishni unutmang. Taomingiz rasmini kutyapman! 💧',
    'Quvvat yig‘amiz! 💪 Balansli tushlik kunning ikkinchi yarmida charchoqni yo‘qotadi. Kundalikka qo‘shing!',
    'Yoqimli ishtaha! 🍛 Qancha kkal qolganini bilish uchun tushligingizni rasmga oling yoki matn yozing ✨',
    'Tushlik vaqti! 🥦 Har bir kiritilgan taom — o‘zingizga bo‘lgan e’tibor belgisi. Davom eting! 💚',
    'Kun o‘rtasi muborak! 🌞 Bugun tushlikda nima bor? Keling, BJU balansini birga tekshiramiz!',
  ],
  ru: [
    'Время обеда! 🥗 Постарайся добавить к основному блюду свежие овощи и белок. Присылай фото — посчитаю за 3 секунды! 📸',
    'Привет! 🍲 Пора восполнить энергию в середине дня. Что сегодня аппетитного на обед? 🥑',
    'Приятного аппетита! 🍜 Сытный обед помогает не переедать вечером. Не забудь отметить блюдо в дневнике!',
    'Обеденный перерыв! ☀️ Сделай фото тарелки — посмотрим, сколько калорий и белка уже набрано 📊',
    'Обед — главная опора дня! 🍗 Курица, рыба или крупа с овощами дадут энергию без тяжести. Что выбрала сегодня?',
    'Привет! 🥗 Маленький совет: выпей стакан воды за 15 минут до обеда. Жду фото твоей тарелочки! 💧',
    'Время подкрепиться! 💪 Сбалансированный обед спасает от вечерней усталости. Запиши приём пищи в CaloFit!',
    'Приятного аппетита! 🍛 Хочешь узнать, сколько ккал осталось до ужина? Отправь фото или напиши, что съела ✨',
    'Обед по расписанию! 🥦 Каждый записанный приём пищи — это забота о себе и шаг к цели 💚',
    'Середина дня! 🌞 Покажи свой обед — проверим баланс белков, жиров и углеводов!',
  ],
  en: [
    'Lunch time! 🥗 Aim for plenty of protein and colorful veggies on your plate. Snap a photo to log it! 📸',
    'Hey! 🍲 Time to recharge mid-day. What delicious lunch are you having today? 🥑',
    'Bon appétit! 🍜 A proper lunch keeps evening cravings away. Log your meal to stay on track!',
    'Lunch break! ☀️ Take 5 seconds to snap your plate and check your daily calorie balance 📊',
    'Fuel up! 🍗 Lean protein + complex carbs + greens is a winning combo. What’s on your menu today?',
    'Quick tip! 🥗 Drink a glass of water before lunch for better digestion. Waiting for your photo! 💧',
    'Mid-day check-in! 💪 A balanced lunch powers your afternoon. Add it to your CaloFit diary!',
    'Enjoy your meal! 🍛 Want to see how many calories you have left for dinner? Send a photo or text ✨',
    'Time to eat! 🥦 Every logged meal is an act of self-care. Keep your streak going! 💚',
    'Lunch o’clock! 🌞 Share your plate and let’s check your protein, fat, and carb balance!',
  ],
};

const DINNER_PHRASES: Record<SupportedLang, string[]> = {
  uz: [
    'Xayrli kech! 🌙 Kechki ovqat yengil va oqsilga boy bo‘lsa, uyqu ham tinch bo‘ladi. Bugun nima tayyorladingiz? 🍽️',
    'Kechki ovqat vaqti! 🐟 Baliq, tovuq yoki sabzavotli salat — kechga eng yaxshi tanlov. Rasm yuboring!',
    'Kechki salom! 🥗 Kunning oxirgi taomini ham kundalikka kiriting, shunda bugungi natijangiz to‘liq bo‘ladi ✨',
    'Yengil kechki ovqat! 🌿 Uxlashdan 2-3 soat oldin ovqatlanish ertangi yengillik garovidir. Nima yedingiz?',
    'Xayrli kech! 🍲 Bugun juda yaxshi harakat qildingiz! Kechki ovqatni belgilab, kunni chiroyli yakunlaylik 💚',
    'Kechki ovqat! 🥑 Tushlikdan keyin qolgan kaloriyangizga qarab porsiyani tanlang. CaloFit sizga yordam beradi!',
    'Salom! 🌙 Kechasi och qolmaslik uchun kechki ovqatga biroz oqsil va ko‘kat qo‘shing. Rasmini tashlang 📸',
    'Kechki tanaffus! ✨ Bugungi kun qanday o‘tdi? Kechki ovqatingizni yozib qo‘ying, treneringiz ham xursand bo‘ladi 😊',
    'Kechki ovqat vaqti! 🥗 Shoshilmasdan, mazza qilib ovqatlaning va natijani saqlang!',
    'Kun yakuniga yaqin! 🌟 Kechki ovqatni kiritib, bugungi kaloriya balansingizni tekshirib oling 📊',
  ],
  ru: [
    'Добрый вечер! 🌙 Лёгкий и белковый ужин — залог отличного сна и лёгкости утром. Что у тебя сегодня? 🍽️',
    'Время ужина! 🐟 Рыба, птица или тёплый салат — идеальный вариант для вечера. Присылай фото!',
    'Вечерний привет! 🥗 Зафиксируй ужин, чтобы дневник за сегодня был полным и точным ✨',
    'Лёгкого ужина! 🌿 Постарайся поужинать за 2–3 часа до сна — организм скажет спасибо. Что на тарелке?',
    'Добрый вечер! 🍲 Ты молодец, что следишь за питанием! Отметь ужин и посмотри свой итог дня 💚',
    'Пора ужинать! 🥑 Загляни в баланс дня, чтобы понять, какая порция подойдёт лучше всего!',
    'Привет! 🌙 Чтобы не тянуло к холодильнику ночью, добавь в ужин белок и овощи. Жду фото 📸',
    'Уютного вечера! ✨ Запиши свой ужин в CaloFit — и пусть серия дней без пропусков продолжается 🔥',
    'Время для ужина! 🥗 Ешь не спеша и с удовольствием — осознанность творит чудеса!',
    'День подходит к концу 🌟 Отметь последний приём пищи и отдыхай с лёгкостью 📊',
  ],
  en: [
    'Good evening! 🌙 A light, protein-rich dinner helps you sleep better and wake up refreshed. What’s for dinner? 🍽️',
    'Dinner time! 🐟 Fish, chicken, or a fresh salad is a great evening choice. Share a photo!',
    'Evening check-in! 🥗 Log your dinner to complete today’s food diary ✨',
    'Light dinner tip! 🌿 Eating 2–3 hours before bed keeps digestion smooth. What are you having?',
    'Good evening! 🍲 You’re doing great today! Log your dinner and check your daily progress 💚',
    'Time for dinner! 🥑 Check your remaining calories first to pick the perfect portion!',
    'Hey! 🌙 Adding protein and veggies to dinner prevents late-night snacking. Snap your plate 📸',
    'Cozy evening! ✨ Log your dinner in CaloFit and keep your daily streak going 🔥',
    'Dinner o’clock! 🥗 Eat slowly, enjoy every bite, and log your meal!',
    'Wrapping up the day 🌟 Record your final meal and check your balance 📊',
  ],
};

const SNACK_PHRASES: Record<SupportedLang, string[]> = {
  uz: [
    'Yengil tamaddi vaqti! 🍎 Bir hovuch yong‘oq, olma yoki yogurt — shirinlik o‘rniga ajoyib tanlov!',
    'Suv ichishni unutmadingizmi? 💧 Ba’zan chanqoqni ochlik bilan adashtiramiz. Bir stakan suv iching va yengil tamaddi qiling!',
    'Foydali perekus! 🥜 Kichik tamaddilarni ham yozib borish natijani tezlashtiradi. Nima tanovul qildingiz? 📸',
    'Kunning ikkinchi yarmi! 🥑 Energiya pasaysa, meva yoki kefir ichib oling — foydali va yengil!',
    'Tamaddi vaqti! 🍓 Shirinlik xohlasangiz, rezavor meva yoki qora shokoladning bir bo‘lagini tanlang ✨',
    'Salom! 🍏 Har bir mayda tamaddi ham hisobda — uni yozib qo‘ying va kechki ochlikdan saqlaning 💚',
    'Quvvat tanaffusi! 🌰 Perekus qilgan bo‘lsangiz, rasm yoki matn yuboring — darrov hisoblayman!',
    'Kichik eslatma: 💧 1 stakan suv + foydali tamaddi = kechki ovqatgacha yaxshi kayfiyat 😊',
  ],
  ru: [
    'Время полезного перекуса! 🍎 Горсть орехов, яблоко или греческий йогурт дадут энергию без лишнего сахара!',
    'Не забыла выпить воды? 💧 Иногда жажда маскируется под голод. Выпей стакан воды и выбери лёгкий перекус!',
    'Полезный полдник! 🥜 Даже маленькие перекусы важно учитывать — они помогают не переесть за ужином 📸',
    'Перерыв на энергию! 🥑 Если захотелось перекусить — фрукт, кефир или горсть ягод будут идеальны!',
    'Время перекуса! 🍓 Хочется сладкого? Попробуй ягоды или пару долек тёмного шоколада ✨',
    'Привет! 🍏 Лёгкий перекус сейчас спасёт от сильного голода вечером. Отметь его в CaloFit 💚',
    'Минутка заботы о себе! 🌰 Если уже перекусила — отправь фото или напиши текстом, я всё посчитаю!',
    'Напоминание: 💧 Стакан чистой воды + полезный перекус = отличный тонус до ужина 😊',
  ],
  en: [
    'Healthy snack time! 🍎 A handful of nuts, an apple, or Greek yogurt keeps your energy steady!',
    'Did you drink water? 💧 Thirst often disguises itself as hunger. Have a glass of water and a light snack!',
    'Afternoon snack! 🥜 Logging even small bites keeps your diary accurate and prevents dinner overeating 📸',
    'Energy boost! 🥑 Feeling hungry? Fruit, kefir, or berries are light and nutritious choices!',
    'Snack break! 🍓 Craving sweets? Try fresh berries or a small square of dark chocolate ✨',
    'Hey! 🍏 A smart snack now saves you from heavy cravings tonight. Log it in CaloFit 💚',
    'Quick check-in! 🌰 Already had a snack? Send a photo or text and I’ll log it right away!',
    'Friendly reminder: 💧 A glass of water + a smart snack keeps you glowing until dinner 😊',
  ],
};

const EVENING_SUMMARY_PHRASES: Record<SupportedLang, string[]> = {
  uz: [
    'Ajoyib kun! 🏆 Bugungi natijalaringizni ko‘rib chiqing — har bir kun sizni maqsadingizga yaqinlashtirmoqda 📊',
    'Xayrli kech! 🌙 CaloFit kundaligingizga kiring va bugun qancha kaloriya va oqsil olganingizni tekshiring 📈',
    'Kun yakuni! ✨ Bugun o‘zingiz uchun qilgan mehnatingiz bilan faxrlaning. Balansni tekshirib, yaxshi dam oling 💚',
    'Natijalarni sarhisob qilamiz! 🔥 Bugungi ovqatlaringiz hammasi kiritildimi? Tekshirib qo‘ying 👇',
    'Tinch tun! 🌠 Ertaga yana yangi kuch bilan davom etamiz. Bugungi kun hisobotingiz tayyor 📊',
    'Barakalla! 👏 Har kuni kundalik yuritish — eng katta intizom. Bugungi balansingizni ko‘ring 💚',
    'Kechki eslatma! 🌟 Agar bugun hali ovqat kiritmagan bo‘lsangiz, hozir 1 daqiqada belgilab qo‘yishingiz mumkin!',
    'Ajoyib harakat! 💪 Bugungi kun yakunini ko‘rib, ertangi rejani tuzib oling ✨',
  ],
  ru: [
    'Отличный день! 🏆 Загляни в CaloFit, чтобы посмотреть свой баланс калорий и БЖУ за сегодня 📊',
    'Добрый вечер! 🌙 Подведём итоги дня — проверь, как прошёл твой рацион сегодня 📈',
    'Итоги дня! ✨ Похвали себя за каждый осознанный выбор сегодня. Проверь дневник и отдыхай 💚',
    'Время подвести черту! 🔥 Все ли приёмы пищи за сегодня записаны? Проверь за 1 клик 👇',
    'Спокойного вечера! 🌠 Завтра новый день и новые победы, а сегодня проверь свой отчёт 📊',
    'Ты молодец! 👏 Регулярность важнее идеальности. Посмотри свой прогресс за сегодня 💚',
    'Вечернее напоминание! 🌟 Если забыла записать что-то за день — самое время добавить, чтобы серия не прервалась!',
    'Отличная работа! 💪 Посмотри итог дня в CaloFit и настройся на классное завтра ✨',
  ],
  en: [
    'Great day! 🏆 Open CaloFit to review today’s calorie and macro balance 📊',
    'Good evening! 🌙 Let’s wrap up the day — check how your nutrition looked today 📈',
    'Daily wrap-up! ✨ Be proud of every healthy choice you made today. Check your diary and rest well 💚',
    'Time to review! 🔥 Did you log all your meals today? Take a quick look 👇',
    'Peaceful evening! 🌠 Tomorrow brings fresh energy — check today’s summary before bed 📊',
    'Way to go! 👏 Consistency beats perfection. Check your progress for today 💚',
    'Evening nudge! 🌟 Forgot to log a meal today? Add it now to keep your streak alive!',
    'Awesome effort! 💪 Review today’s summary in CaloFit and get ready for a great tomorrow ✨',
  ],
};

@Injectable()
export class TelegramService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TelegramService.name);
  private botToken: string;
  private webAppBaseUrl: string;
  private isPolling = false;
  private lastUpdateId = 0;

  private activeChatIds: Set<number> = new Set();
  private mutedChatIds: Set<number> = new Set();
  private trainerChatIds: Set<number> = new Set();
  private pendingInviteByChatId: Map<number, string> = new Map();
  private chatInputMode: Map<number, 'awaiting_weight' | 'awaiting_meal'> =
    new Map();
  private userLanguages: Map<number, SupportedLang> = new Map();
  private lastPhraseIndices: Record<string, number> = {};
  private lastAnalyzedMeal: Map<
    number,
    {
      foodName: string;
      portionSize?: string;
      calories: number;
      protein: number;
      fat: number;
      carbs: number;
      healthAdvice?: string;
      timestamp: number;
    }
  > = new Map();

  constructor(
    private config: ConfigService,
    private aiService: AiService,
    private prisma: PrismaService,
    private chatService: ChatService,
  ) {
    this.botToken =
      this.config.get<string>('TELEGRAM_BOT_TOKEN') ||
      '8838776318:AAH0rDl8PJxjvGHlmuEoDhevWouUN5kzU-c';
    // Store base URL without locale path — locale is appended dynamically per user
    const rawUrl =
      this.config.get<string>('TELEGRAM_WEBAPP_URL') ||
      'https://calofit-liart.vercel.app/uz/dashboard';
    // Strip any trailing locale/path like /ru/dashboard to get base URL
    this.webAppBaseUrl = rawUrl.replace(/\/(uz|ru|en)(\/.*)?$/, '');
  }

  private async sendChatAction(chatId: number, action = 'typing') {
    try {
      await fetch(
        `https://api.telegram.org/bot${this.botToken}/sendChatAction`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chat_id: chatId, action }),
        },
      );
    } catch {}
  }

  // ─── Dynamic WebApp URL per User Language ────────────────────
  private getWebAppUrl(chatId?: number): string {
    const lang = chatId ? this.getUserLang(chatId) : 'uz';
    const invite = chatId ? this.pendingInviteByChatId.get(chatId) : undefined;
    const base = `${this.webAppBaseUrl}/${lang}/dashboard`;
    return invite ? `${base}?invite=${encodeURIComponent(invite)}` : base;
  }

  async onModuleInit() {
    this.logger.log('Initializing Telegram Bot Service...');
    await this.loadSubscribersFromDatabase();
    await this.setupBotCommandsAndMenu();
    this.startLongPolling();
    this.startScheduledNotificationTimer();
  }

  onModuleDestroy() {
    this.isPolling = false;
  }

  // ─── Load Subscribers from PostgreSQL ──────────────────────
  private async loadSubscribersFromDatabase() {
    try {
      const subscribers = await this.prisma.telegramSubscriber.findMany();
      for (const s of subscribers) {
        const numId = parseInt(s.chatId, 10);
        if (!isNaN(numId)) {
          this.activeChatIds.add(numId);
          if (s.lang === 'uz' || s.lang === 'ru' || s.lang === 'en') {
            this.userLanguages.set(numId, s.lang as SupportedLang);
          }
        }
      }
      this.logger.log(
        `Loaded ${this.activeChatIds.size} saved Telegram subscribers from PostgreSQL database.`,
      );
    } catch (err: any) {
      this.logger.warn(
        `Could not load Telegram subscribers from database: ${err?.message}`,
      );
    }
  }

  // ─── Persist Subscriber to PostgreSQL ──────────────────────
  private async persistSubscriber(
    chatId: number,
    fromUser?: any,
    lang?: SupportedLang,
  ) {
    this.activeChatIds.add(chatId);
    const chatIdStr = String(chatId);
    const userLang = lang || this.getUserLang(chatId);

    try {
      await this.prisma.telegramSubscriber.upsert({
        where: { chatId: chatIdStr },
        update: {
          telegramId: fromUser?.id ? String(fromUser.id) : undefined,
          username: fromUser?.username || undefined,
          firstName: fromUser?.first_name || undefined,
          lang: userLang,
        },
        create: {
          chatId: chatIdStr,
          telegramId: fromUser?.id ? String(fromUser.id) : undefined,
          username: fromUser?.username || undefined,
          firstName: fromUser?.first_name || undefined,
          lang: userLang,
        },
      });
    } catch (err: any) {
      this.logger.warn(`Could not persist subscriber ${chatId}: ${err?.message}`);
    }

    try {
      const dbUser = await this.prisma.user.findFirst({
        where: {
          OR: [
            { telegramChatId: chatIdStr },
            ...(fromUser?.id ? [{ telegramId: String(fromUser.id) }] : []),
          ],
        },
        select: { role: true },
      });
      if (dbUser && (dbUser.role === 'TRAINER' || dbUser.role === 'ADMIN')) {
        this.trainerChatIds.add(chatId);
      } else {
        this.trainerChatIds.delete(chatId);
      }
    } catch {}
  }

  // ─── Setup Bot Menu Button & Commands ───────────────────────
  private async setupBotCommandsAndMenu() {
    try {
      // 1. Set Chat Menu Button to open WebApp (default locale)
      await fetch(
        `https://api.telegram.org/bot${this.botToken}/setChatMenuButton`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            menu_button: {
              type: 'web_app',
              text: '📱 CaloFit',
              web_app: { url: this.getWebAppUrl() },
            },
          }),
        },
      );

      // 2. Set Bot Commands — comprehensive list
      await fetch(
        `https://api.telegram.org/bot${this.botToken}/setMyCommands`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            commands: [
              { command: 'start', description: '🚀 Главное меню / Boshlash' },
              { command: 'app', description: '📱 Открыть CaloFit / Ilovani ochish' },
              { command: 'notify', description: '🔔 Уведомления: Вкл / Выкл' },
              { command: 'lang', description: '🌐 Язык / Til / Language' },
              { command: 'remind', description: '⏰ Тестовое напоминание' },
              { command: 'profile', description: '👤 Мой профиль / Profil' },
              { command: 'stats', description: '📊 Статистика / Stats' },
              { command: 'help', description: '❓ Помощь / Yordam' },
            ],
          }),
        },
      );

      this.logger.log(
        'Telegram Bot WebApp Menu and Commands set successfully.',
      );
    } catch (err: any) {
      this.logger.error(
        'Failed to setup Telegram Bot commands/menu',
        err?.message,
      );
    }
  }

  // ─── Long Polling ──────────────────────────────────────────
  private async startLongPolling() {
    this.isPolling = true;
    while (this.isPolling) {
      try {
        const res = await fetch(
          `https://api.telegram.org/bot${this.botToken}/getUpdates?offset=${this.lastUpdateId + 1}&timeout=10`,
        );

        if (res.ok) {
          const data = await res.json();
          if (data.ok && Array.isArray(data.result)) {
            for (const update of data.result) {
              this.lastUpdateId = update.update_id;
              await this.handleUpdate(update);
            }
          }
        }
      } catch (err: any) {
        await new Promise((r) => setTimeout(r, 3000));
      }
    }
  }

  // ─── Main Update Router ────────────────────────────────────
  private async handleUpdate(update: any) {
    // 1. Callback Query (Language buttons clicked)
    if (update.callback_query) {
      await this.handleCallbackQuery(update.callback_query);
      return;
    }

    const message = update.message;
    if (!message) return;

    const chatId = message.chat?.id;
    if (!chatId) return;

    // Track active subscriber and save persistently in DB
    const langCode = message.from?.language_code || 'uz';
    const detectedLang: SupportedLang = langCode.startsWith('ru')
      ? 'ru'
      : langCode.startsWith('en')
        ? 'en'
        : 'uz';

    if (!this.userLanguages.has(chatId)) {
      this.userLanguages.set(chatId, detectedLang);
    }

    await this.persistSubscriber(chatId, message.from, this.getUserLang(chatId));

    // 2. Text Commands & Button Presses
    if (message.text) {
      const text = message.text.trim();
      if (text.startsWith('/start') || text.startsWith('/menu')) {
        const parts = text.split(/\s+/);
        const startParam = parts[1]?.trim();
        if (startParam) {
          await this.handleStartInvite(chatId, message.from, startParam);
        }
        await this.sendLanguageSelectionMenu(
          chatId,
          message.from?.first_name || 'Друг',
        );
      } else if (await this.handleButtonTextCommand(chatId, text)) {
        return;
      } else if (this.chatInputMode.get(chatId) === 'awaiting_weight') {
        await this.handleWeightInput(chatId, text);
      } else if (this.chatInputMode.get(chatId) === 'awaiting_meal') {
        await this.handleTextMealLog(chatId, text);
      } else if (text.startsWith('/notify_off') || text.startsWith('/mute')) {
        this.mutedChatIds.add(chatId);
        const lang = this.getUserLang(chatId);
        const msg =
          lang === 'uz'
            ? "🔕 Eslatmalar o'chirildi! Qayta yoqish uchun /notify yozing."
            : lang === 'en'
              ? '🔕 Reminders turned off! Type /notify to turn back on.'
              : '🔕 Уведомления выключены! Чтобы включить их снова, отправьте /notify.';
        await this.sendCustomMessage(chatId, msg);
      } else if (text.startsWith('/notify_on') || text.startsWith('/unmute')) {
        this.mutedChatIds.delete(chatId);
        const lang = this.getUserLang(chatId);
        const msg =
          lang === 'uz'
            ? '🔔 Eslatmalar yoqildi! CaloFit ovqatlanishni eslatib turadi.'
            : lang === 'en'
              ? '🔔 Reminders turned on! CaloFit will gently remind you to log meals.'
              : '🔔 Уведомления включены! CaloFit будет мягко напоминать вам о питании и воде.';
        await this.sendCustomMessage(chatId, msg);
      } else if (
        text.startsWith('/notify') ||
        text.startsWith('/notifications') ||
        text.startsWith('/reminders')
      ) {
        await this.sendNotificationsMenu(chatId);
      } else if (text.startsWith('/lang') || text.startsWith('/language')) {
        await this.sendLanguageOnlyMenu(chatId);
      } else if (text.startsWith('/help')) {
        await this.sendHelpMessage(chatId);
      } else if (text.startsWith('/profile')) {
        await this.sendWebAppPage(chatId, 'profile');
      } else if (text.startsWith('/stats')) {
        await this.sendWebAppPage(chatId, 'dashboard');
      } else if (text.startsWith('/app')) {
        await this.sendAppLauncherMessage(chatId);
      } else if (text.startsWith('/remind')) {
        await this.sendRandomNotification(chatId, 'lunch');
      } else {
        const lang = this.getUserLang(chatId);
        await this.sendChatAction(chatId, 'typing');

        const recentMeal = this.lastAnalyzedMeal.get(chatId);
        const hasRecentMeal =
          recentMeal && Date.now() - recentMeal.timestamp < 60 * 60 * 1000;
        const mealContext = hasRecentMeal
          ? `Блюдо: ${recentMeal.foodName}, порция: ${recentMeal.portionSize || 'порция'}, калории: ${recentMeal.calories} ккал, белки: ${recentMeal.protein}г, жиры: ${recentMeal.fat}г, углеводы: ${recentMeal.carbs}г.`
          : undefined;

        try {
          const reply = await this.chatService.getResponse({
            message: text,
            mealContext,
          });

          await fetch(
            `https://api.telegram.org/bot${this.botToken}/sendMessage`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                chat_id: chatId,
                text: reply,
                parse_mode: 'Markdown',
                reply_markup: {
                  inline_keyboard: [
                    [
                      {
                        text:
                          lang === 'uz'
                            ? '🚀 CaloFit App-ni ochish'
                            : lang === 'en'
                              ? '🚀 Open CaloFit App'
                              : '🚀 Открыть CaloFit App',
                        web_app: { url: this.getWebAppUrl(Number(chatId) || undefined) },
                      },
                    ],
                  ],
                },
              }),
            },
          );
        } catch {
          const fallbackText =
            lang === 'uz'
              ? `Salom, ${message.from?.first_name || ''}! 👋\nKaloriyalarigizni hisoblash yoki AI Dietolog bilan muloqot qilish uchun pastdagi tugmani bosing yoki taom rasmini yuboring! 📸`
              : lang === 'en'
                ? `Hello, ${message.from?.first_name || ''}! 👋\nTo calculate calories or talk to AI Dietician, tap the button below or send a meal photo! 📸`
                : `Привет, ${message.from?.first_name || ''}! 👋\nЧтобы посчитать калории или спросить ИИ Диетолога — просто нажми кнопку ниже или отправь фото еды! 📸`;
          await this.sendCustomMessage(chatId, fallbackText);
        }
      }
    }

    // 3. Photo uploads
    if (message.photo && Array.isArray(message.photo)) {
      await this.handlePhotoAnalysis(chatId, message.photo);
    }
  }

  // ─── Persistent Bottom Reply Keyboard ───────────────────────
  private getPersistentKeyboard(chatId: number) {
    const lang = this.getUserLang(chatId);
    const isTrainer = this.trainerChatIds.has(chatId);

    const openApp =
      lang === 'uz'
        ? '🚀 CaloFit App-ni ochish'
        : lang === 'en'
          ? '🚀 Open CaloFit App'
          : '🚀 Открыть CaloFit App';

    const logMealBtn =
      lang === 'uz'
        ? '📸 Ovqat yozish'
        : lang === 'en'
          ? '📸 Log Meal'
          : '📸 Записать еду';
    const balanceBtn =
      lang === 'uz'
        ? '📊 Bugungi balans'
        : lang === 'en'
          ? '📊 My Balance'
          : '📊 Мой баланс';
    const weightBtn =
      lang === 'uz'
        ? '⚖️ Vazn kiritish'
        : lang === 'en'
          ? '⚖️ Log Weight'
          : '⚖️ Записать вес';
    const notifyBtn =
      lang === 'uz'
        ? '🔔 Eslatmalar'
        : lang === 'en'
          ? '🔔 Reminders'
          : '🔔 Уведомления';
    const langBtn =
      lang === 'uz' ? '🌐 Til' : lang === 'en' ? '🌐 Language' : '🌐 Язык';
    const helpBtn =
      lang === 'uz' ? '❓ Yordam' : lang === 'en' ? '❓ Help' : '❓ Помощь';

    const keyboard: any[][] = [
      [{ text: openApp, web_app: { url: this.getWebAppUrl(chatId) } }],
      [{ text: logMealBtn }, { text: balanceBtn }],
      [{ text: weightBtn }, { text: notifyBtn }],
    ];

    if (isTrainer) {
      const clientsBtn =
        lang === 'uz'
          ? '🏋️ O‘quvchilarim'
          : lang === 'en'
            ? '🏋️ My Clients'
            : '🏋️ Мои ученицы';
      const missingBtn =
        lang === 'uz'
          ? '🔴 Kim kiritmadi'
          : lang === 'en'
            ? '🔴 Missing Today'
            : '🔴 Кто не ел';
      keyboard.push([{ text: clientsBtn }, { text: missingBtn }]);
    }

    keyboard.push([{ text: langBtn }, { text: helpBtn }]);

    return {
      keyboard,
      resize_keyboard: true,
      is_persistent: true,
    };
  }

  // ─── Language & Main Menu on /start ─────────────────────────
  private async sendLanguageSelectionMenu(chatId: number, firstName: string) {
    const lang = this.getUserLang(chatId);
    const isMuted = this.mutedChatIds.has(chatId);
    const welcomeText =
      lang === 'uz'
        ? `Salom, ${firstName}! 👋 **CaloFit** ilovasiga xush kelibsiz!\n\nIlovani ishga tushirish uchun pastdagi **«🚀 CaloFit App-ni ochish»** tugmasini bosing 👇`
        : lang === 'en'
          ? `Hello, ${firstName}! 👋 Welcome to **CaloFit**!\n\nTap the **«🚀 Open CaloFit App»** button below to launch the app 👇`
          : `Привет, ${firstName}! 👋 Добро пожаловать в **CaloFit**!\n\nНажмите кнопку **«🚀 Открыть CaloFit App»** внизу экрана, чтобы запустить приложение 👇`;

    const notifyBtnText = isMuted
      ? (lang === 'uz' ? '🔕 Eslatmalar: O\'chiq' : lang === 'en' ? '🔕 Reminders: OFF' : '🔕 Уведомления: Выкл')
      : (lang === 'uz' ? '🔔 Eslatmalar: Yoqiq' : lang === 'en' ? '🔔 Reminders: ON' : '🔔 Уведомления: Вкл');

    // 1. Send welcome message with persistent reply keyboard (fixed button at the bottom of the chat)
    await fetch(`https://api.telegram.org/bot${this.botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: welcomeText,
        parse_mode: 'Markdown',
        reply_markup: this.getPersistentKeyboard(chatId),
      }),
    });

    // 2. Send inline settings menu for language and notification toggles
    const settingsPrompt =
      lang === 'uz'
        ? '⚙️ **Til va sozlamalar:**'
        : lang === 'en'
          ? '⚙️ **Language & Settings:**'
          : '⚙️ **Язык и настройки:**';

    const appBtnText =
      lang === 'uz'
        ? '🚀 CaloFit App-ni ochish'
        : lang === 'en'
          ? '🚀 Open CaloFit App'
          : '🚀 Открыть CaloFit App';

    await fetch(`https://api.telegram.org/bot${this.botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: settingsPrompt,
        parse_mode: 'Markdown',
        reply_markup: {
          inline_keyboard: [
            [
              {
                text: appBtnText,
                web_app: { url: this.getWebAppUrl(chatId) },
              },
            ],
            [
              { text: notifyBtnText, callback_data: 'menu_notify' },
            ],
            [
              { text: "🇺🇿 O'zbekcha", callback_data: 'set_lang_uz' },
              { text: '🇷🇺 Русский', callback_data: 'set_lang_ru' },
              { text: '🇬🇧 English', callback_data: 'set_lang_en' },
            ],
          ],
        },
      }),
    });
  }

  // ─── Notification Settings Menu (/notify) ───────────────────
  private async sendNotificationsMenu(chatId: number) {
    const lang = this.getUserLang(chatId);
    const isMuted = this.mutedChatIds.has(chatId);

    let text = '';
    let toggleBtnText = '';
    let testBtnText = '';
    let backBtnText = '';

    if (lang === 'uz') {
      text = `🔔 **Eslatmalar sozlamalari**\n\nHozirgi holat: ${isMuted ? "🔕 **O'chirilgan** (Sizga eslatmalar kelmaydi)" : "🔔 **Yoqilgan** (Ertalab, tushlik, kechki ovqat vaqti eslatiladi)"}\n\nQuyidagi tugmalar orqali xabarlarni yoqishingiz yoki o'chirishingiz mumkin:`;
      toggleBtnText = isMuted ? "🔔 Eslatmalarni yoqish" : "🔕 Eslatmalarni o'chirish";
      testBtnText = "⏰ Sinov eslatmasi";
      backBtnText = "📱 Ilovani ochish";
    } else if (lang === 'en') {
      text = `🔔 **Notification Settings**\n\nCurrent status: ${isMuted ? "🔕 **Disabled** (You will not receive meal reminders)" : "🔔 **Enabled** (Morning, lunch, snack, dinner reminders)"}\n\nYou can enable or mute reminders using the buttons below:`;
      toggleBtnText = isMuted ? "🔔 Turn ON Reminders" : "🔕 Turn OFF Reminders";
      testBtnText = "⏰ Test Reminder";
      backBtnText = "📱 Open App";
    } else {
      text = `🔔 **Настройки напоминаний и уведомлений**\n\nТекущий статус: ${isMuted ? "🔕 **Выключены** (напоминания о приёмах пищи не приходят)" : "🔔 **Включены** (бот напоминает о завтраке, обеде, перекусе и ужине)"}\n\nВы можете в любой момент включить или выключить напоминания кнопками ниже:`;
      toggleBtnText = isMuted ? "🔔 Включить напоминания" : "🔕 Выключить напоминания";
      testBtnText = "⏰ Тестовое напоминание";
      backBtnText = "📱 Открыть CaloFit";
    }

    const callbackData = isMuted ? 'toggle_notify_on' : 'toggle_notify_off';

    await fetch(`https://api.telegram.org/bot${this.botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: 'Markdown',
        reply_markup: {
          inline_keyboard: [
            [{ text: toggleBtnText, callback_data: callbackData }],
            [
              { text: testBtnText, callback_data: 'send_test_remind' },
              { text: '🌐 Til / Язык', callback_data: 'menu_lang' },
            ],
            [
              {
                text: backBtnText,
                web_app: { url: this.getWebAppUrl(chatId) },
              },
            ],
          ],
        },
      }),
    });
  }

  // ─── Handle Callback Query ──────────────────────────────────
  private async handleCallbackQuery(cb: any) {
    const chatId = cb.message?.chat?.id;
    const data = cb.data;
    if (!chatId || !data) return;

    // Answer callback query to remove loading spinner in Telegram
    try {
      await fetch(
        `https://api.telegram.org/bot${this.botToken}/answerCallbackQuery`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ callback_query_id: cb.id }),
        },
      );
    } catch {}

    const lang = this.getUserLang(chatId);

    if (data.startsWith('set_lang_')) {
      const selectedLang = data.replace('set_lang_', '') as SupportedLang;
      this.userLanguages.set(chatId, selectedLang);
      await this.persistSubscriber(chatId, cb.from, selectedLang);
      await this.sendLanguageConfirmedMessage(chatId, selectedLang);
    } else if (data === 'toggle_notify_off') {
      this.mutedChatIds.add(chatId);
      const msg =
        lang === 'uz'
          ? "🔕 **Eslatmalar muvaffaqiyatli o'chirildi!**\nSizga avtomatik eslatmalar kelmaydi. Qayta yoqish uchun /notify yozing."
          : lang === 'en'
            ? '🔕 **Reminders disabled!**\nYou will no longer receive automated notifications. Type /notify to re-enable.'
            : '🔕 **Уведомления успешно выключены!**\nБот больше не будет присылать напоминания о еде и воде. Вы всегда можете включить их командой /notify.';
      await this.sendCustomMessage(chatId, msg);
    } else if (data === 'toggle_notify_on') {
      this.mutedChatIds.delete(chatId);
      const msg =
        lang === 'uz'
          ? '🔔 **Eslatmalar yoqildi!**\nCaloFit sizga vaqtida ovqatlanish va suv ichishni eslatib turadi.'
          : lang === 'en'
            ? '🔔 **Reminders enabled!**\nCaloFit will gently remind you to log meals and stay hydrated.'
            : '🔔 **Уведомления включены!**\nCaloFit будет напоминать вам о приемах пищи и водном балансе.';
      await this.sendCustomMessage(chatId, msg);
    } else if (data === 'menu_notify') {
      await this.sendNotificationsMenu(chatId);
    } else if (data === 'menu_lang') {
      await this.sendLanguageOnlyMenu(chatId);
    } else if (data === 'send_test_remind') {
      await this.sendRandomNotification(chatId, 'lunch');
    } else if (data.startsWith('ask_meal:')) {
      const type = data.replace('ask_meal:', '');
      await this.handleAskMealQuery(chatId, type);
    } else if (data === 'log_last_meal') {
      await this.saveLastAnalyzedMealToLog(chatId);
    } else if (data === 'prompt_add_meal') {
      this.chatInputMode.set(chatId, 'awaiting_meal');
      await this.sendMealPromptMessage(chatId);
    } else if (data === 'prompt_log_weight') {
      this.chatInputMode.set(chatId, 'awaiting_weight');
      await this.sendWeightPromptMessage(chatId);
    } else if (data === 'trainer_remind_missing') {
      await this.remindMissingFromTelegram(chatId);
    }
  }

  // ─── Confirmation Message after Language Selection ──────────
  private async sendLanguageConfirmedMessage(
    chatId: number,
    lang: SupportedLang,
  ) {
    let text = '';
    let buttonLabel = '';

    if (lang === 'uz') {
      text = `✅ **Til tanlandi: O'zbekcha!** 🇺🇿\n\n🎯 **CaloFit imkoniyatlari:**\n\n1️⃣ Pastdagi **«🚀 CaloFit App-ni ochish»** tugmasini bosing.\n2️⃣ Ilova avtomatik tarzda Telegram profilingiz orqali tizimga kiradi!\n3️⃣ 4 kunlik bepul sinov davri (Trial) taqdim etiladi.\n4️⃣ Taom rasmini yuboring — AI 3 sekundda kkal va makronutrientlarni hisoblaydi!\n\n👇 **Ilovaga kirish uchun bosing:**`;
      buttonLabel = '🚀 CaloFit App-ni ochish';
    } else if (lang === 'en') {
      text = `✅ **Language set to English!** 🇬🇧\n\n🎯 **CaloFit Guide:**\n\n1️⃣ Tap the **«🚀 Open CaloFit App»** button below.\n2️⃣ Instant 1-click login with your Telegram profile.\n3️⃣ Enjoy 4 days free trial to test all AI features.\n4️⃣ Snap a photo of any meal to instantly calculate calories & macros!\n\n👇 **Tap below to start:**`;
      buttonLabel = '🚀 Open CaloFit App';
    } else {
      text = `✅ **Язык выбран: Русский!** 🇷🇺\n\n🎯 **Как пользоваться CaloFit:**\n\n1️⃣ Нажмите кнопку **«🚀 Открыть CaloFit App»** ниже (или синюю кнопку меню слева внизу).\n2️⃣ Вход произойдет **автоматически** в 1 клик через ваш Telegram!\n3️⃣ Вам доступно **4 дня бесплатного премиум-доступа**!\n4️⃣ Делайте фото любого блюда — ИИ моментально рассчитает калории, белки, жиры и углеводы!\n\n👇 **Жмите кнопку ниже, чтобы запустить:**`;
      buttonLabel = '🚀 Открыть CaloFit App';
    }

    await fetch(`https://api.telegram.org/bot${this.botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: 'Markdown',
        reply_markup: this.getPersistentKeyboard(chatId),
      }),
    });
  }

  private async sendAppLauncherMessage(chatId: number) {
    const lang = this.getUserLang(chatId);
    const text =
      lang === 'uz'
        ? 'CaloFit ilovasini ishga tushirish uchun pastdagi **«🚀 CaloFit App-ni ochish»** tugmasini bosing 👇'
        : lang === 'en'
          ? 'Tap the **«🚀 Open CaloFit App»** button below to launch CaloFit WebApp 👇'
          : 'Нажмите кнопку **«🚀 Открыть CaloFit App»** внизу экрана, чтобы запустить приложение 👇';

    await fetch(`https://api.telegram.org/bot${this.botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: 'Markdown',
        reply_markup: this.getPersistentKeyboard(chatId),
      }),
    });
  }

  // ─── /lang — Standalone Language Selection ─────────────────
  private async sendLanguageOnlyMenu(chatId: number) {
    const lang = this.getUserLang(chatId);
    const text =
      lang === 'uz'
        ? '🌐 **Tilni tanlang:**'
        : lang === 'en'
          ? '🌐 **Select your language:**'
          : '🌐 **Выберите язык:**';

    await fetch(`https://api.telegram.org/bot${this.botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: 'Markdown',
        reply_markup: {
          inline_keyboard: [
            [
              { text: "🇺🇿 O'zbekcha", callback_data: 'set_lang_uz' },
              { text: '🇷🇺 Русский', callback_data: 'set_lang_ru' },
              { text: '🇬🇧 English', callback_data: 'set_lang_en' },
            ],
          ],
        },
      }),
    });
  }

  // ─── /help — Feature Guide ────────────────────────────────
  private async sendHelpMessage(chatId: number) {
    const lang = this.getUserLang(chatId);

    let helpText: string;
    let appBtnLabel: string;

    if (lang === 'uz') {
      helpText =
        `❓ **CaloFit yordam menyu**\n\n` +
        `📱 /app — CaloFit ilovasini ochish\n` +
        `🔔 /notify — Eslatmalarni sozlash (Yoqish/O'chirish)\n` +
        `🌐 /lang — Tilni o'zgartirish\n` +
        `👤 /profile — Profilni ko'rish va tahrirlash\n` +
        `📊 /stats — Bugungi kunlik statistika\n` +
        `⏰ /remind — Sinov eslatmasi\n\n` +
        `📸 **Taom rasmini yuboring** — AI bir necha sekundda kaloriyalarni hisoblaydi!\n\n` +
        `💡 Pastdagi 📱 CaloFit tugmasini ham istalgan vaqtda bosishingiz mumkin.`;
      appBtnLabel = '📱 CaloFit-ni ochish';
    } else if (lang === 'en') {
      helpText =
        `❓ **CaloFit Help Guide**\n\n` +
        `📱 /app — Open CaloFit App\n` +
        `🔔 /notify — Notification Settings (Enable/Disable)\n` +
        `🌐 /lang — Change language\n` +
        `👤 /profile — View & edit your profile\n` +
        `📊 /stats — Today's calorie statistics\n` +
        `⏰ /remind — Get a meal reminder\n\n` +
        `📸 **Send a food photo** — AI calculates calories in seconds!\n\n` +
        `💡 You can also tap the 📱 CaloFit button below at any time.`;
      appBtnLabel = '📱 Open CaloFit';
    } else {
      helpText =
        `❓ **Меню помощи CaloFit**\n\n` +
        `📱 /app — Открыть приложение CaloFit\n` +
        `🔔 /notify — Настройки уведомлений (Вкл/Выкл)\n` +
        `🌐 /lang — Сменить язык интерфейса\n` +
        `👤 /profile — Профиль и настройки\n` +
        `📊 /stats — Статистика калорий за сегодня\n` +
        `⏰ /remind — Тестовое напоминание\n\n` +
        `📸 **Отправьте фото еды** — ИИ рассчитает калории за секунды!\n\n` +
        `💡 Вы также можете нажать синюю кнопку меню внизу в любое время.`;
      appBtnLabel = '📱 Открыть CaloFit';
    }

    await fetch(`https://api.telegram.org/bot${this.botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: helpText,
        parse_mode: 'Markdown',
        reply_markup: {
          inline_keyboard: [
            [{ text: appBtnLabel, web_app: { url: this.getWebAppUrl(chatId) } }],
          ],
        },
      }),
    });
  }

  // ─── /profile, /stats — Open WebApp at a specific page ────
  private async sendWebAppPage(chatId: number, page: 'profile' | 'dashboard') {
    const lang = this.getUserLang(chatId);
    const pageUrl = `${this.webAppBaseUrl}/${lang}/${page}`;

    let text: string;
    let btnLabel: string;

    if (page === 'profile') {
      text =
        lang === 'uz'
          ? '👤 Profilingizni ko\'rish va tahrirlash uchun pastdagi tugmani bosing:'
          : lang === 'en'
            ? '👤 Tap below to view and edit your profile:'
            : '👤 Нажмите ниже, чтобы посмотреть и изменить свой профиль:';
      btnLabel =
        lang === 'uz' ? '👤 Profilni ochish' : lang === 'en' ? '👤 Open Profile' : '👤 Открыть профиль';
    } else {
      text =
        lang === 'uz'
          ? '📊 Bugungi kunlik statistikangizni ko\'ring:'
          : lang === 'en'
            ? '📊 View your daily calorie statistics:'
            : '📊 Посмотрите статистику калорий за сегодня:';
      btnLabel =
        lang === 'uz' ? '📊 Statistikani ochish' : lang === 'en' ? '📊 Open Stats' : '📊 Открыть статистику';
    }

    await fetch(`https://api.telegram.org/bot${this.botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: 'Markdown',
        reply_markup: {
          inline_keyboard: [
            [{ text: btnLabel, web_app: { url: pageUrl } }],
          ],
        },
      }),
    });
  }

  // ─── Send Custom Message with WebApp Inline Button ──────────
  public async sendCustomMessage(
    chatId: number,
    text: string,
    buttonText?: string,
  ) {
    const lang = this.getUserLang(chatId);
    const label =
      buttonText ||
      (lang === 'uz'
        ? '📱 CaloFit-ni ochish'
        : lang === 'en'
          ? '📱 Open CaloFit'
          : '📱 Открыть CaloFit');

    await fetch(`https://api.telegram.org/bot${this.botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: 'Markdown',
        reply_markup: {
          inline_keyboard: [
            [{ text: label, web_app: { url: this.getWebAppUrl(chatId) } }],
          ],
        },
      }),
    });
  }

  // ─── Photo Analysis Handler ────────────────────────────────
  private async handlePhotoAnalysis(chatId: number, photos: any[]) {
    const lang = this.getUserLang(chatId);
    const waitMsg =
      lang === 'uz'
        ? '📸 Rasm qabul qilindi! AI yordamida tahlil qilinmoqda...'
        : lang === 'en'
          ? '📸 Photo received! Analyzing meal with AI...'
          : '📸 Снимок получен! Анализирую тарелку с помощью ИИ...';

    try {
      await this.sendCustomMessage(chatId, waitMsg);

      const largestPhoto = photos[photos.length - 1];
      const fileRes = await fetch(
        `https://api.telegram.org/bot${this.botToken}/getFile?file_id=${largestPhoto.file_id}`,
      );
      const fileData = await fileRes.json();

      if (!fileData.ok || !fileData.result?.file_path) {
        throw new Error('Could not fetch file path');
      }

      const photoUrl = `https://api.telegram.org/file/bot${this.botToken}/${fileData.result.file_path}`;
      const imgRes = await fetch(photoUrl);
      const arrayBuffer = await imgRes.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);

      // AI Analysis in user's language
      const result = await this.aiService.analyzeFood(
        buffer,
        'image/jpeg',
        lang,
      );

      // Save to cache for quick Q&A
      this.lastAnalyzedMeal.set(chatId, {
        foodName: result.foodName,
        portionSize: result.portionSize,
        calories: result.calories,
        protein: result.protein,
        fat: result.fat,
        carbs: result.carbs,
        healthAdvice: result.healthAdvice || '',
        timestamp: Date.now(),
      });

      let msgText = '';
      if (lang === 'uz') {
        msgText = `🥗 **Taom tahlili natijasi:**\n\n📌 **${result.foodName}**\n⚖️ Portsiya: ${result.portionSize}\n🔥 Kaloriya: **${result.calories} kkal**\n\n🔹 Oqsil: ${result.protein}g\n🔹 Yog': ${result.fat}g\n🔹 Uglevod: ${result.carbs}g\n\n💡 **Dietolog maslahati:**\n${result.healthAdvice || "Sog'lom taom!"}\n\n👇 *Quyidagi tugmalar orqali taom haqida tezkor savol bering:*`;
      } else if (lang === 'en') {
        msgText = `🥗 **Meal Analysis Result:**\n\n📌 **${result.foodName}**\n⚖️ Portion: ${result.portionSize}\n🔥 Calories: **${result.calories} kcal**\n\n🔹 Protein: ${result.protein}g\n🔹 Fat: ${result.fat}g\n🔹 Carbs: ${result.carbs}g\n\n💡 **Dietician Advice:**\n${result.healthAdvice || 'Healthy meal!'}\n\n👇 *Ask instant questions about this dish below:*`;
      } else {
        msgText = `🥗 **Результат анализа блюда:**\n\n📌 **${result.foodName}**\n⚖️ Порция: ${result.portionSize}\n🔥 Калории: **${result.calories} ккал**\n\n🔹 Белки: ${result.protein}г\n🔹 Жиры: ${result.fat}г\n🔹 Углеводы: ${result.carbs}г\n\n💡 **Совет диетолога:**\n${result.healthAdvice || 'Сбалансированное блюдо!'}\n\n👇 *Задайте вопрос ИИ об этом блюде в 1 клик:*`;
      }

      const qHealthy =
        lang === 'uz' ? '🥗 Foydalimi?' : lang === 'en' ? '🥗 Is it healthy?' : '🥗 Полезно ли?';
      const qDiet =
        lang === 'uz' ? '📉 Ozishda mumkinmi?' : lang === 'en' ? '📉 For weight loss?' : '📉 При похудении?';
      const qNight =
        lang === 'uz' ? '🌙 Kechqurun yesa bo‘ladimi?' : lang === 'en' ? '🌙 Eat at night?' : '🌙 Можно на ночь?';
      const qMuscle =
        lang === 'uz' ? '🏋️ Massa uchun mosmi?' : lang === 'en' ? '🏋️ Muscle gain?' : '🏋️ Для набора массы?';
      const appBtn =
        lang === 'uz' ? '🚀 CaloFit App-ni ochish' : lang === 'en' ? '🚀 Open CaloFit App' : '🚀 Открыть CaloFit App';

      const saveLogBtn =
        lang === 'uz'
          ? '✅ Kundalikka qo‘shish'
          : lang === 'en'
            ? '✅ Log to Diary'
            : '✅ Записать в дневник';

      await fetch(`https://api.telegram.org/bot${this.botToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text: msgText,
          parse_mode: 'Markdown',
          reply_markup: {
            inline_keyboard: [
              [{ text: saveLogBtn, callback_data: 'log_last_meal' }],
              [
                { text: qHealthy, callback_data: 'ask_meal:healthy' },
                { text: qDiet, callback_data: 'ask_meal:diet' },
              ],
              [
                { text: qNight, callback_data: 'ask_meal:night' },
                { text: qMuscle, callback_data: 'ask_meal:muscle' },
              ],
              [
                {
                  text: appBtn,
                  web_app: { url: this.getWebAppUrl(chatId) },
                },
              ],
            ],
          },
        }),
      });
    } catch (err: any) {
      const responseMsg = err?.response?.message || err?.message;
      let errText =
        lang === 'uz'
          ? "⚠️ Kechirasiz, rasmdan ovqat aniqlanmadi yoki tahlil qilib bo'lmadi. Qaytadan aniqroq rasm yuboring!"
          : lang === 'en'
            ? '⚠️ Sorry, could not identify food in this photo. Please send a clearer picture!'
            : '⚠️ Извините, на фото не обнаружена еда или не удалось её распознать. Попробуйте сделать более чёткий снимок!';

      if (responseMsg && typeof responseMsg === 'string' && !responseMsg.includes('AI_')) {
        errText = `⚠️ ${responseMsg}`;
      }
      await this.sendCustomMessage(chatId, errText);
    }
  }

  // ─── Handle Direct Meal Questions from Inline Buttons ────────
  private async handleAskMealQuery(chatId: number, type: string) {
    const lang = this.getUserLang(chatId);
    const meal = this.lastAnalyzedMeal.get(chatId);

    let question = '';
    if (type === 'healthy') {
      question =
        lang === 'uz'
          ? 'Bu taom salomatlik va organizm uchun qanchalik foydali? Qanday afzalliklari bor?'
          : lang === 'en'
            ? 'How healthy is this dish for the body? What are the key benefits?'
            : 'Насколько это блюдо полезно для организма и здоровья? В чем его главная польза?';
    } else if (type === 'diet') {
      question =
        lang === 'uz'
          ? "Bu taomni vazn yo'qotish (ozish) va kaloriya tanqisligi paytida iste'mol qilsa bo'ladimi?"
          : lang === 'en'
            ? 'Can I eat this dish for weight loss and calorie deficit diet? Any tips?'
            : 'Можно ли есть это блюдо при похудении и сбросе веса? Не помешает ли дефициту калорий?';
    } else if (type === 'night') {
      question =
        lang === 'uz'
          ? "Bu taomni kechki ovqatga yoki yotishdan oldin yesa bo'ladimi? Uyqu va qomatga ta'siri qanday?"
          : lang === 'en'
            ? 'Can I eat this dish for dinner or late at night? How does it affect sleep and weight?'
            : 'Можно ли есть это блюдо на ужин или на ночь? Как оно повлияет на сон и фигуру?';
    } else if (type === 'muscle') {
      question =
        lang === 'uz'
          ? "Bu taom mushak massasini oshirish va fitnes mashg'ulotlaridan keyin mos keladimi?"
          : lang === 'en'
            ? 'Is this dish suitable for muscle gain, protein intake, and post-workout?'
            : 'Подходит ли это блюдо для набора мышечной массы, белка и после тренировки?';
    } else {
      question =
        lang === 'uz'
          ? 'Bu taom haqida umumiy dietologik xulosa bering.'
          : lang === 'en'
            ? 'Provide an overall dietician summary for this dish.'
            : 'Дайте краткую диетологическую оценку этому блюду.';
    }

    const mealContext = meal
      ? `Блюдо: ${meal.foodName}, порция: ${meal.portionSize || 'порция'}, калории: ${meal.calories} ккал, белки: ${meal.protein}г, жиры: ${meal.fat}г, углеводы: ${meal.carbs}г.`
      : undefined;

    await this.sendChatAction(chatId, 'typing');

    try {
      const reply = await this.chatService.getResponse({
        message: question,
        mealContext,
      });

      const header =
        lang === 'uz'
          ? `🤖 **AI Dietolog javobi** (${meal?.foodName || 'Taom'}):\n\n`
          : lang === 'en'
            ? `🤖 **AI Dietitian Answer** (${meal?.foodName || 'Dish'}):\n\n`
            : `🤖 **ИИ-Диетолог** (${meal?.foodName || 'Блюдо'}):\n\n`;

      const appBtn =
        lang === 'uz'
          ? '🚀 CaloFit App-ni ochish'
          : lang === 'en'
            ? '🚀 Open CaloFit App'
            : '🚀 Открыть CaloFit App';

      await fetch(`https://api.telegram.org/bot${this.botToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text: `${header}${reply}`,
          parse_mode: 'Markdown',
          reply_markup: {
            inline_keyboard: [
              [
                {
                  text: appBtn,
                  web_app: { url: this.getWebAppUrl(chatId) },
                },
              ],
            ],
          },
        }),
      });
    } catch {
      await this.sendCustomMessage(
        chatId,
        lang === 'uz'
          ? 'Kechirasiz, javob olishda xatolik yuz berdi. Qaytadan urinib koring.'
          : 'Извините, не удалось получить ответ диетолога. Попробуйте еще раз.',
      );
    }
  }

  // ─── Non-repetitive Phrase Picker per Language ─────────────
  private getRandomPhrase(
    chatId: number,
    category: 'morning' | 'lunch' | 'dinner' | 'snack' | 'summary',
  ): string {
    const lang = this.getUserLang(chatId);
    let phrasesMap: Record<SupportedLang, string[]>;

    switch (category) {
      case 'morning':
        phrasesMap = MORNING_PHRASES;
        break;
      case 'lunch':
        phrasesMap = LUNCH_PHRASES;
        break;
      case 'snack':
        phrasesMap = SNACK_PHRASES;
        break;
      case 'dinner':
        phrasesMap = DINNER_PHRASES;
        break;
      case 'summary':
      default:
        phrasesMap = EVENING_SUMMARY_PHRASES;
        break;
    }

    const phrases = phrasesMap[lang] || phrasesMap.uz;
    const key = `${chatId}_${category}`;
    const lastIdx = this.lastPhraseIndices[key] ?? -1;

    let nextIdx: number;
    do {
      nextIdx = Math.floor(Math.random() * phrases.length);
    } while (phrases.length > 1 && nextIdx === lastIdx);

    this.lastPhraseIndices[key] = nextIdx;
    return phrases[nextIdx];
  }

  private getUserLang(chatId: number): SupportedLang {
    return this.userLanguages.get(chatId) || 'uz';
  }

  // ─── Broadcast Notification to All Active Users ───────────
  public async broadcastNotification(
    category: 'morning' | 'lunch' | 'dinner' | 'snack' | 'summary',
  ) {
    this.logger.log(
      `Broadcasting ${category} reminder to ${this.activeChatIds.size} subscribers...`,
    );

    const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000);

    for (const chatId of Array.from(this.activeChatIds)) {
      if (this.mutedChatIds.has(chatId)) {
        continue;
      }
      try {
        // Anti-spam: skip meal reminder if user already logged a meal in the last 2 hours
        if (category !== 'summary') {
          const user = await this.findUserByChatId(chatId);
          if (user) {
            const recentMeal = await this.prisma.mealLog.findFirst({
              where: { userId: user.id, loggedAt: { gte: twoHoursAgo } },
              select: { id: true },
            });
            if (recentMeal) {
              continue;
            }
          }
        }

        const text = this.getRandomPhrase(chatId, category);
        await this.sendCustomMessage(chatId, text);
      } catch (err: any) {
        // Ignore dead chat IDs
      }
    }
  }

  public async sendRandomNotification(
    chatId: number,
    category: 'morning' | 'lunch' | 'dinner' | 'snack' | 'summary',
  ) {
    const text = this.getRandomPhrase(chatId, category);
    await this.sendCustomMessage(chatId, text);
  }

  // ─── Scheduled Reminders Timer (Uzbekistan Time: Asia/Tashkent UTC+5) ─────
  private startScheduledNotificationTimer() {
    let lastFiredSlot = '';

    setInterval(() => {
      // Get current time in Uzbekistan timezone (Asia/Tashkent UTC+5)
      const options: Intl.DateTimeFormatOptions = {
        timeZone: 'Asia/Tashkent',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      };
      const formatter = new Intl.DateTimeFormat('en-GB', options);
      const parts = formatter.formatToParts(new Date());
      const hours = parseInt(
        parts.find((p) => p.type === 'hour')?.value || '0',
        10,
      );
      const minutes = parseInt(
        parts.find((p) => p.type === 'minute')?.value || '0',
        10,
      );

      const slotKey = `${hours}:${minutes}`;
      if (lastFiredSlot === slotKey) return;

      // Morning 08:30 UZB
      if (hours === 8 && minutes === 30) {
        lastFiredSlot = slotKey;
        this.broadcastNotification('morning');
      }
      // Lunch 13:00 UZB
      if (hours === 13 && minutes === 0) {
        lastFiredSlot = slotKey;
        this.broadcastNotification('lunch');
      }
      // Snack 16:30 UZB
      if (hours === 16 && minutes === 30) {
        lastFiredSlot = slotKey;
        this.broadcastNotification('snack');
      }
      // Dinner 19:30 UZB
      if (hours === 19 && minutes === 30) {
        lastFiredSlot = slotKey;
        this.broadcastNotification('dinner');
      }
      // Evening Summary 21:30 UZB
      if (hours === 21 && minutes === 30) {
        lastFiredSlot = slotKey;
        this.broadcastNotification('summary');
      }
    }, 20000);
  }

  async sendDirectNotification(
    chatId: string | number,
    text: string,
  ): Promise<boolean> {
    if (!this.botToken || !chatId) return false;
    try {
      const res = await fetch(
        `https://api.telegram.org/bot${this.botToken}/sendMessage`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: chatId,
            text,
            parse_mode: 'HTML',
            reply_markup: {
              inline_keyboard: [
                [
                  {
                    text: '🚀 Открыть CaloFit',
                    web_app: { url: this.getWebAppUrl(Number(chatId) || undefined) },
                  },
                ],
              ],
            },
          }),
        },
      );
      return res.ok;
    } catch (err) {
      this.logger.warn(`Failed to send direct TG message to ${chatId}: ${err}`);
      return false;
    }
  }

  // ─── Find Linked DB User by ChatId ──────────────────────────
  private async findUserByChatId(chatId: number) {
    return this.prisma.user.findFirst({
      where: {
        OR: [
          { telegramChatId: String(chatId) },
          { telegramId: String(chatId) },
        ],
      },
      include: { profile: true },
    });
  }

  private getLocalMealType(): MealType {
    const localHour = (new Date().getUTCHours() + 5) % 24;
    if (localHour >= 5 && localHour < 11) return MealType.BREAKFAST;
    if (localHour >= 11 && localHour < 16) return MealType.LUNCH;
    if (localHour >= 18 && localHour < 23) return MealType.DINNER;
    return MealType.SNACK;
  }

  private buildProgressBar(calories: number, goal: number): string {
    const safeGoal = goal > 0 ? goal : 2000;
    const ratio = Math.min(1, calories / safeGoal);
    const filled = Math.round(ratio * 8);
    const empty = Math.max(0, 8 - filled);
    const bar = '🟩'.repeat(filled) + '⬜'.repeat(empty);
    const pct = Math.round((calories / safeGoal) * 100);
    return `${bar} <b>${Math.round(calories)} / ${safeGoal}</b> (${pct}%)`;
  }

  // ─── 5. Deep-link Invite (/start FIT-XXXXXX) ────────────────
  private async handleStartInvite(
    chatId: number,
    fromUser: any,
    rawParam: string,
  ) {
    const code = rawParam.trim().toUpperCase();
    if (!code.startsWith('FIT-')) return;

    this.pendingInviteByChatId.set(chatId, code);
    const lang = this.getUserLang(chatId);

    const trainer = await this.prisma.user.findFirst({
      where: { inviteCode: code, role: { in: ['TRAINER', 'ADMIN'] } },
      select: {
        id: true,
        email: true,
        telegramUsername: true,
        profile: { select: { name: true } },
      },
    });

    if (!trainer) return;
    const trainerName =
      trainer.profile?.name || trainer.telegramUsername || trainer.email;

    const existingUser = await this.prisma.user.findFirst({
      where: {
        OR: [
          { telegramChatId: String(chatId) },
          ...(fromUser?.id ? [{ telegramId: String(fromUser.id) }] : []),
        ],
      },
      select: { id: true },
    });

    if (existingUser) {
      await this.prisma.user.update({
        where: { id: existingUser.id },
        data: { trainerId: trainer.id },
      });
    }

    const msg =
      lang === 'uz'
        ? `✅ Siz <b>${trainerName}</b> trenerga ulandingiz! Ilovani oching 👇`
        : lang === 'en'
          ? `✅ You are linked to trainer <b>${trainerName}</b>! Open the app below 👇`
          : `✅ Вы автоматически привязаны к тренеру <b>${trainerName}</b>! Нажмите «Открыть CaloFit» ниже 👇`;

    await this.sendDirectNotification(chatId, msg);
  }

  // ─── Button-Driven Commands (No '/' needed) ─────────────────
  private async handleButtonTextCommand(
    chatId: number,
    text: string,
  ): Promise<boolean> {
    if (
      text === '📸 Записать еду' ||
      text === '📸 Ovqat yozish' ||
      text === '📸 Log Meal'
    ) {
      this.chatInputMode.set(chatId, 'awaiting_meal');
      await this.sendMealPromptMessage(chatId);
      return true;
    }

    if (
      text === '📊 Мой баланс' ||
      text === '📊 Bugungi balans' ||
      text === '📊 My Balance'
    ) {
      this.chatInputMode.delete(chatId);
      await this.sendMyDailyBalance(chatId);
      return true;
    }

    if (
      text === '⚖️ Записать вес' ||
      text === '⚖️ Vazn kiritish' ||
      text === '⚖️ Log Weight'
    ) {
      this.chatInputMode.set(chatId, 'awaiting_weight');
      await this.sendWeightPromptMessage(chatId);
      return true;
    }

    if (
      text === '🔔 Уведомления' ||
      text === '🔔 Eslatmalar' ||
      text === '🔔 Reminders'
    ) {
      this.chatInputMode.delete(chatId);
      await this.sendNotificationsMenu(chatId);
      return true;
    }

    if (text === '🌐 Язык' || text === '🌐 Til' || text === '🌐 Language') {
      this.chatInputMode.delete(chatId);
      await this.sendLanguageOnlyMenu(chatId);
      return true;
    }

    if (text === '❓ Помощь' || text === '❓ Yordam' || text === '❓ Help') {
      this.chatInputMode.delete(chatId);
      await this.sendHelpMessage(chatId);
      return true;
    }

    if (
      text === '🏋️ Мои ученицы' ||
      text === '🏋️ O‘quvchilarim' ||
      text === '🏋️ My Clients'
    ) {
      this.chatInputMode.delete(chatId);
      await this.sendTrainerClientsSummary(chatId, false);
      return true;
    }

    if (
      text === '🔴 Кто не ел' ||
      text === '🔴 Kim kiritmadi' ||
      text === '🔴 Missing Today'
    ) {
      this.chatInputMode.delete(chatId);
      await this.sendTrainerClientsSummary(chatId, true);
      return true;
    }

    return false;
  }

  private async sendMealPromptMessage(chatId: number) {
    const lang = this.getUserLang(chatId);
    const msg =
      lang === 'uz'
        ? '📸 Taom rasmini yuboring <b>yoki matn bilan yozing</b> (masalan: <i>«2 ta tuxum va sutli kofe»</i>):'
        : lang === 'en'
          ? '📸 Send a meal photo <b>or type what you ate</b> (e.g., <i>"2 boiled eggs and coffee"</i>):'
          : '📸 Отправьте фото еды <b>или просто напишите текстом</b> (например: <i>«Съела 2 яйца и кофе с молоком»</i>):';
    await this.sendDirectNotification(chatId, msg);
  }

  private async sendWeightPromptMessage(chatId: number) {
    const lang = this.getUserLang(chatId);
    const msg =
      lang === 'uz'
        ? '⚖️ Bugungi vazningizni raqam bilan yozing (masalan: <b>68.5</b>):'
        : lang === 'en'
          ? '⚖️ Reply with your current weight as a number (e.g. <b>68.5</b>):'
          : '⚖️ Напишите ваш текущий вес числом (например: <b>68.5</b>):';
    await this.sendDirectNotification(chatId, msg);
  }

  // ─── 3. Log Weight Directly in Bot ──────────────────────────
  private async handleWeightInput(chatId: number, text: string) {
    const lang = this.getUserLang(chatId);
    const normalized = text.replace(',', '.').replace(/[^\d.]/g, '');
    const weight = parseFloat(normalized);

    if (!weight || isNaN(weight) || weight < 25 || weight > 350) {
      const err =
        lang === 'uz'
          ? '⚠️ Iltimos, to‘g‘ri vazn kiriting (masalan: 68.5)'
          : lang === 'en'
            ? '⚠️ Please enter a valid weight number (e.g. 68.5)'
            : '⚠️ Пожалуйста, введите вес числом от 25 до 350 (например: 68.5)';
      await this.sendDirectNotification(chatId, err);
      return;
    }

    this.chatInputMode.delete(chatId);
    const user = await this.findUserByChatId(chatId);
    if (!user) {
      const notLinked =
        lang === 'ru'
          ? '⚠️ Сначала откройте CaloFit App один раз, чтобы привязать ваш профиль.'
          : lang === 'en'
            ? '⚠️ Please open CaloFit App once to link your profile.'
            : '⚠️ Profilingizni ulash uchun avval CaloFit ilovasini bir marta oching.';
      await this.sendDirectNotification(chatId, notLinked);
      return;
    }

    const prevWeight = user.profile?.weightKg
      ? Number(user.profile.weightKg)
      : null;

    await this.prisma.weightLog.create({
      data: { userId: user.id, weightKg: weight },
    });

    if (user.profile) {
      await this.prisma.profile.update({
        where: { userId: user.id },
        data: { weightKg: weight },
      });
    }

    const diff =
      prevWeight !== null ? Math.round((weight - prevWeight) * 10) / 10 : 0;
    const diffText =
      diff !== 0 ? ` (${diff > 0 ? `+${diff}` : diff} кг)` : '';

    const okMsg =
      lang === 'uz'
        ? `✅ Vazn saqlandi: <b>${weight} kg</b>${diffText}!`
        : lang === 'en'
          ? `✅ Weight updated: <b>${weight} kg</b>${diffText}!`
          : `✅ Вес обновлён: <b>${weight} кг</b>${diffText}!`;

    await this.sendDirectNotification(chatId, okMsg);
  }

  // ─── 1 & 4. Log Meal by Text + Daily Progress Bar ──────────
  private async handleTextMealLog(chatId: number, text: string) {
    this.chatInputMode.delete(chatId);
    const lang = this.getUserLang(chatId);
    await this.sendChatAction(chatId, 'typing');

    const user = await this.findUserByChatId(chatId);
    if (!user) {
      const notLinked =
        lang === 'ru'
          ? '⚠️ Сначала откройте CaloFit App один раз, чтобы привязать ваш дневник.'
          : lang === 'en'
            ? '⚠️ Please open CaloFit App once to link your diary.'
            : '⚠️ Kundaligingizni ulash uchun avval CaloFit ilovasini bir marta oching.';
      await this.sendDirectNotification(chatId, notLinked);
      return;
    }

    try {
      const prompt = `Оцени блюдо из текста: "${text}". Верни ТОЛЬКО валидный JSON без markdown: {"foodName": string, "portionSize": string, "calories": number, "protein": number, "fat": number, "carbs": number, "healthAdvice": string}. Язык ответа: ${lang}.`;
      const raw = await this.chatService.getResponse({ message: prompt });
      const jsonMatch = raw.match(/\{[\s\S]*\}/);
      if (!jsonMatch) throw new Error('NO_JSON');
      const parsed = JSON.parse(jsonMatch[0]);

      const cal = Math.max(0, Math.round(Number(parsed.calories) || 0));
      const p = Math.max(0, Math.round(Number(parsed.protein) || 0));
      const f = Math.max(0, Math.round(Number(parsed.fat) || 0));
      const c = Math.max(0, Math.round(Number(parsed.carbs) || 0));

      await this.prisma.mealLog.create({
        data: {
          userId: user.id,
          mealType: this.getLocalMealType(),
          foodName: String(parsed.foodName || text).slice(0, 250),
          portionSize: String(parsed.portionSize || '1 порция').slice(0, 90),
          calories: cal,
          protein: p,
          fat: f,
          carbs: c,
          ingredients: [],
          healthAdvice: parsed.healthAdvice || null,
        },
      });

      await this.sendMealLoggedWithProgress(
        chatId,
        user.id,
        user.profile?.dailyCalorieGoal ?? 2000,
        String(parsed.foodName || text),
        cal,
      );
    } catch {
      const err =
        lang === 'uz'
          ? '⚠️ Taomni aniqlab bo‘lmadi. Iltimos, aniqroq yozing yoki rasm yuboring.'
          : lang === 'en'
            ? '⚠️ Could not parse meal. Please describe it more clearly or send a photo.'
            : '⚠️ Не удалось распознать блюдо. Напишите чуть подробнее или отправьте фото!';
      await this.sendDirectNotification(chatId, err);
    }
  }

  private async saveLastAnalyzedMealToLog(chatId: number) {
    const lang = this.getUserLang(chatId);
    const meal = this.lastAnalyzedMeal.get(chatId);
    if (!meal) {
      await this.sendDirectNotification(
        chatId,
        '⚠️ Сначала отправьте фото блюда.',
      );
      return;
    }

    const user = await this.findUserByChatId(chatId);
    if (!user) {
      await this.sendDirectNotification(
        chatId,
        '⚠️ Откройте CaloFit App один раз, чтобы привязать ваш дневник.',
      );
      return;
    }

    await this.prisma.mealLog.create({
      data: {
        userId: user.id,
        mealType: this.getLocalMealType(),
        foodName: meal.foodName.slice(0, 250),
        portionSize: (meal.portionSize || '1 порция').slice(0, 90),
        calories: meal.calories,
        protein: meal.protein,
        fat: meal.fat,
        carbs: meal.carbs,
        ingredients: [],
        healthAdvice: meal.healthAdvice || null,
      },
    });

    await this.sendMealLoggedWithProgress(
      chatId,
      user.id,
      user.profile?.dailyCalorieGoal ?? 2000,
      meal.foodName,
      meal.calories,
    );
  }

  private async sendMealLoggedWithProgress(
    chatId: number,
    userId: string,
    dailyGoal: number,
    foodName: string,
    addedCal: number,
  ) {
    const lang = this.getUserLang(chatId);
    const dateStr = format(new Date(), 'yyyy-MM-dd');
    const startOfDay = new Date(`${dateStr}T00:00:00.000Z`);
    const endOfDay = new Date(`${dateStr}T23:59:59.999Z`);

    const todayLogs = await this.prisma.mealLog.findMany({
      where: { userId, loggedAt: { gte: startOfDay, lte: endOfDay } },
      select: { calories: true },
    });
    const totalCal = todayLogs.reduce((s, m) => s + Number(m.calories), 0);
    const bar = this.buildProgressBar(totalCal, dailyGoal);

    const text =
      lang === 'uz'
        ? `✅ <b>Saqlandi:</b> ${foodName} (+${Math.round(addedCal)} kkal)\n\n📊 Bugungi natija:\n${bar}`
        : lang === 'en'
          ? `✅ <b>Logged:</b> ${foodName} (+${Math.round(addedCal)} kcal)\n\n📊 Today's progress:\n${bar}`
          : `✅ <b>Записано:</b> ${foodName} (+${Math.round(addedCal)} ккал)\n\n📊 Баланс за сегодня:\n${bar}`;

    const addMoreLabel =
      lang === 'uz'
        ? '📸 Yana qo‘shish'
        : lang === 'en'
          ? '📸 Add another meal'
          : '📸 Добавить ещё';

    await fetch(`https://api.telegram.org/bot${this.botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: 'HTML',
        reply_markup: {
          inline_keyboard: [
            [{ text: addMoreLabel, callback_data: 'prompt_add_meal' }],
            [
              {
                text:
                  lang === 'uz'
                    ? '🚀 CaloFit App'
                    : lang === 'en'
                      ? '🚀 Open CaloFit'
                      : '🚀 Открыть CaloFit',
                web_app: { url: this.getWebAppUrl(chatId) },
              },
            ],
          ],
        },
      }),
    });
  }

  private async sendMyDailyBalance(chatId: number) {
    const lang = this.getUserLang(chatId);
    const user = await this.findUserByChatId(chatId);
    if (!user) {
      await this.sendDirectNotification(
        chatId,
        '⚠️ Откройте CaloFit App один раз, чтобы увидеть свой баланс.',
      );
      return;
    }

    const dateStr = format(new Date(), 'yyyy-MM-dd');
    const startOfDay = new Date(`${dateStr}T00:00:00.000Z`);
    const endOfDay = new Date(`${dateStr}T23:59:59.999Z`);
    const logs = await this.prisma.mealLog.findMany({
      where: { userId: user.id, loggedAt: { gte: startOfDay, lte: endOfDay } },
      select: { calories: true, protein: true, fat: true, carbs: true },
    });

    const totals = logs.reduce(
      (acc, l) => ({
        cal: acc.cal + Number(l.calories),
        p: acc.p + Number(l.protein),
        f: acc.f + Number(l.fat),
        c: acc.c + Number(l.carbs),
      }),
      { cal: 0, p: 0, f: 0, c: 0 },
    );

    const goal = user.profile?.dailyCalorieGoal ?? 2000;
    const bar = this.buildProgressBar(totals.cal, goal);
    const text =
      lang === 'uz'
        ? `📊 <b>Bugungi balansingiz:</b>\n${bar}\n\n🍽️ Ovqatlar: ${logs.length}\n🔹 Oqsil: ${Math.round(totals.p)}g · Yog‘: ${Math.round(totals.f)}g · Uglevod: ${Math.round(totals.c)}g`
        : lang === 'en'
          ? `📊 <b>Your Daily Balance:</b>\n${bar}\n\n🍽️ Meals: ${logs.length}\n🔹 P: ${Math.round(totals.p)}g · F: ${Math.round(totals.f)}g · C: ${Math.round(totals.c)}g`
          : `📊 <b>Ваш баланс за сегодня:</b>\n${bar}\n\n🍽️ Приёмов пищи: ${logs.length}\n🔹 Б: ${Math.round(totals.p)}г · Ж: ${Math.round(totals.f)}г · У: ${Math.round(totals.c)}г`;

    await this.sendDirectNotification(chatId, text);
  }

  // ─── 2. Trainer Commands via Buttons in Telegram ────────────
  private async sendTrainerClientsSummary(
    chatId: number,
    onlyMissing: boolean,
  ) {
    const trainer = await this.findUserByChatId(chatId);
    if (!trainer || (trainer.role !== 'TRAINER' && trainer.role !== 'ADMIN')) {
      await this.sendDirectNotification(
        chatId,
        '⚠️ Эта кнопка доступна только тренерам.',
      );
      return;
    }

    const dateStr = format(new Date(), 'yyyy-MM-dd');
    const startOfDay = new Date(`${dateStr}T00:00:00.000Z`);
    const endOfDay = new Date(`${dateStr}T23:59:59.999Z`);

    const clients = await this.prisma.user.findMany({
      where: { trainerId: trainer.id },
      select: {
        email: true,
        telegramUsername: true,
        profile: { select: { name: true, dailyCalorieGoal: true } },
        mealLogs: {
          where: { loggedAt: { gte: startOfDay, lte: endOfDay } },
          select: { calories: true },
        },
      },
    });

    if (clients.length === 0) {
      await this.sendDirectNotification(
        chatId,
        `👥 У вас пока нет подключённых учениц.\nВаш инвайт-код: <b>${trainer.inviteCode || 'откройте /trainer'}</b>`,
      );
      return;
    }

    const list = onlyMissing
      ? clients.filter((c) => c.mealLogs.length === 0)
      : clients;

    if (onlyMissing && list.length === 0) {
      await this.sendDirectNotification(
        chatId,
        '🎉 Все ваши ученицы сегодня уже записали питание!',
      );
      return;
    }

    const lines = list.slice(0, 20).map((c) => {
      const name =
        c.profile?.name ||
        (c.telegramUsername ? `@${c.telegramUsername}` : c.email.split('@')[0]);
      const cal = Math.round(
        c.mealLogs.reduce((s, m) => s + Number(m.calories), 0),
      );
      const goal = c.profile?.dailyCalorieGoal ?? 2000;
      const icon = c.mealLogs.length === 0 ? '🔴' : cal > goal * 1.1 ? '🟠' : '🟢';
      return `${icon} <b>${name}</b> — ${cal} / ${goal} ккал`;
    });

    const title = onlyMissing
      ? `🔴 <b>Не ели сегодня (${list.length}):</b>`
      : `🏋️ <b>Ваши ученицы (${list.length}):</b>`;

    await fetch(`https://api.telegram.org/bot${this.botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: `${title}\n\n${lines.join('\n')}`,
        parse_mode: 'HTML',
        reply_markup: {
          inline_keyboard: [
            [
              {
                text: '🔔 Напомнить не евшим',
                callback_data: 'trainer_remind_missing',
              },
            ],
            [
              {
                text: '🚀 Открыть кабинет тренера',
                web_app: { url: `${this.webAppBaseUrl}/${this.getUserLang(chatId)}/trainer` },
              },
            ],
          ],
        },
      }),
    });
  }

  private async remindMissingFromTelegram(chatId: number) {
    const trainer = await this.findUserByChatId(chatId);
    if (!trainer || (trainer.role !== 'TRAINER' && trainer.role !== 'ADMIN')) {
      return;
    }

    const dateStr = format(new Date(), 'yyyy-MM-dd');
    const startOfDay = new Date(`${dateStr}T00:00:00.000Z`);
    const endOfDay = new Date(`${dateStr}T23:59:59.999Z`);

    const clients = await this.prisma.user.findMany({
      where: { trainerId: trainer.id },
      select: {
        telegramChatId: true,
        mealLogs: {
          where: { loggedAt: { gte: startOfDay, lte: endOfDay } },
          select: { id: true },
        },
      },
    });

    const missing = clients.filter((c) => c.mealLogs.length === 0);
    const trainerName =
      trainer.profile?.name || trainer.telegramUsername || 'Тренер';
    let sent = 0;

    for (const c of missing) {
      if (c.telegramChatId) {
        const ok = await this.sendDirectNotification(
          c.telegramChatId,
          `👋 Привет! <b>${trainerName}</b> напоминает: не забудь записать сегодняшний рацион в CaloFit 💚`,
        );
        if (ok) sent++;
      }
    }

    await this.sendDirectNotification(
      chatId,
      `✅ Напоминания отправлены: <b>${sent} из ${missing.length}</b>.`,
    );
  }

  // ─── Weekly Sunday Weight Check-In (09:00 GMT+5) ────────────
  @Cron('0 4 * * 0')
  async sendWeeklyWeightCheckIn() {
    try {
      const users = await this.prisma.user.findMany({
        where: { telegramChatId: { not: null } },
        select: { telegramChatId: true },
      });

      for (const u of users) {
        if (!u.telegramChatId) continue;
        await fetch(
          `https://api.telegram.org/bot${this.botToken}/sendMessage`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              chat_id: u.telegramChatId,
              text: '⚖️ <b>Воскресный чек-ин веса!</b>\nНажмите кнопку ниже и отправьте свой текущий вес, чтобы обновить график прогресса 💚',
              parse_mode: 'HTML',
              reply_markup: {
                inline_keyboard: [
                  [
                    {
                      text: '⚖️ Записать вес',
                      callback_data: 'prompt_log_weight',
                    },
                  ],
                ],
              },
            }),
          },
        );
      }
    } catch (err) {
      this.logger.error('Failed to send weekly weight check-in', err);
    }
  }
}

