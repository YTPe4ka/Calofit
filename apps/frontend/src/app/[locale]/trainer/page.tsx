'use client';

import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/providers/auth-provider';
import { useParams } from 'next/navigation';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import { Link } from '@/i18n/routing';
import { WeightChart } from '@/components/WeightChart';
import {
  Users,
  Copy,
  RefreshCw,
  Search,
  ChevronLeft,
  Calendar,
  Scale,
  Ruler,
  Flame,
  Utensils,
  MessageCircle,
  CheckCircle2,
  AlertCircle,
  Clock,
  TrendingDown,
  TrendingUp,
  Sparkles,
  ArrowLeft,
  X,
  Bell,
  Send,
  Edit3,
  Check,
} from 'lucide-react';

interface TrainerProfile {
  id: string;
  email: string;
  name: string;
  role: 'TRAINER' | 'ADMIN';
  inviteCode: string;
  clientCount: number;
  isAdminImpersonation?: boolean;
}

interface ClientSummary {
  id: string;
  email: string;
  telegramUsername: string | null;
  hasTelegram?: boolean;
  name: string;
  gender: 'MALE' | 'FEMALE' | null;
  heightCm: number | null;
  currentWeightKg: number | null;
  startWeightKg: number | null;
  targetWeightKg?: number | null;
  weightDelta: number;
  streakDays?: number;
  behavior?: {
    alerts: Array<'LATE_NIGHT' | 'JUNK_STREAK' | 'OVER_STREAK'>;
    rating: 'STAR' | 'NEEDS_MOTIVATION' | 'NORMAL';
    lateNightCount?: number;
    junkCount?: number;
    overDays?: number;
  };
  goal: 'LOSE_WEIGHT' | 'MAINTAIN' | 'GAIN_WEIGHT' | null;
  dailyCalorieGoal: number;
  today: {
    date: string;
    calories: number;
    protein: number;
    fat: number;
    carbs: number;
    mealsCount: number;
    lastMealAt: string | null;
    status: 'NONE' | 'LOW' | 'ON_TRACK' | 'OVER';
  };
}

interface ClientDetails {
  id: string;
  email: string;
  telegramUsername: string | null;
  hasTelegram?: boolean;
  streakDays?: number;
  behavior?: {
    alerts: Array<'LATE_NIGHT' | 'JUNK_STREAK' | 'OVER_STREAK'>;
    rating: 'STAR' | 'NEEDS_MOTIVATION' | 'NORMAL';
    lateNightCount?: number;
    junkCount?: number;
    overDays?: number;
  };
  name: string;
  profile: {
    name: string;
    dateOfBirth: string;
    gender: 'MALE' | 'FEMALE';
    heightCm: number;
    weightKg: number;
    targetWeightKg?: number | null;
    goal: 'LOSE_WEIGHT' | 'MAINTAIN' | 'GAIN_WEIGHT';
    dailyCalorieGoal: number;
  } | null;
  weightHistory: Array<{
    id: string;
    weightKg: number;
    note: string | null;
    recordedAt: string;
  }>;
  progressPhotos?: Array<{
    id: string;
    imageUrl: string;
    weightKg: number | null;
    note: string | null;
    takenAt: string;
  }>;
  weeklySummary: Array<{
    date: string;
    calories: number;
    mealsCount: number;
  }>;
}

interface TrainerNoteItem {
  id: string;
  date: string;
  message: string;
  createdAt: string;
}

interface ClientMealsResponse {
  date: string;
  dailyCalorieGoal: number;
  summary: {
    totalCalories: number;
    totalProtein: number;
    totalFat: number;
    totalCarbs: number;
    logCount: number;
  };
  logs: Array<{
    id: string;
    mealType: 'BREAKFAST' | 'LUNCH' | 'DINNER' | 'SNACK';
    foodName: string;
    portionSize: string;
    calories: number;
    protein: number;
    fat: number;
    carbs: number;
    imageUrl: string | null;
    ingredients: string[];
    healthAdvice: string | null;
    loggedAt: string;
  }>;
  notes?: TrainerNoteItem[];
}

const MEAL_EMOJI: Record<string, string> = {
  BREAKFAST: '🌅',
  LUNCH: '☀️',
  DINNER: '🌙',
  SNACK: '🍎',
};

function getTodayStr() {
  return new Date().toISOString().slice(0, 10);
}

function getTrainerText(locale: string) {
  if (locale === 'uz') {
    return {
      dateLocale: 'uz-UZ',
      loadingTrainer: 'Trener kabineti yuklanmoqda...',
      accessDeniedTitle: 'Faqat trenerlar uchun',
      accessDeniedDesc:
        'Sizning hisobingizda TRAINER roli yo‘q. Admin panelidan trener huquqini berishni so‘rang.',
      backHome: 'Bosh sahifaga',
      title: 'Trener kabineti',
      subtitle: 'Ishtirokchilar ovqatlanishi, kaloriya va vazn nazorati',
      refresh: 'Yangilash',
      remindMissingBtn: 'Kiritmaganlarga eslatish',
      sending: 'Yuborilmoqda...',
      inviteTitle: 'Ishtirokchilar uchun taklif kodi',
      inviteHint:
        'Ishtirokchi ushbu kodni Profilida kiritadi (yoki havola orqali o‘tadi) va ro‘yxatingizda paydo bo‘ladi.',
      copyCode: 'Kodni nusxalash',
      regenCode: 'Yangi kod yaratish',
      copyLink: 'Havolani nusxalash',
      codeCopied: 'Kod nusxalandi!',
      linkCopied: 'Taklif havolasi nusxalandi!',
      newCodeMsg: 'Yangi kod:',
      total: 'Jami',
      ate: 'Kiritdi',
      notEaten: 'Kiritmadi',
      filterAll: 'Barchasi',
      filterNone: '🔴 Bugun ovqat kiritmagan',
      filterOnTrack: '🟢 Me’yorda',
      filterOver: '🟠 Me’yordan oshgan',
      filterStar: '⭐ Barakalla!',
      filterMotivate: '⚠️ Qo‘llab-quvvatlash kerak',
      badgeStar: '⭐ Barakalla!',
      badgeLateNight: '🌙 Kechasi ovqatlanadi',
      badgeJunk: '🍦 Shirinlik / Fastfud',
      badgeOverStreak: '⚠️ Ketma-ket me’yordan oshdi',
      praiseBtn: 'Maqtash',
      praiseSent: 'Maqtov Telegramga yuborildi:',
      tgLinkBtn: 'Telegram bot havolasi',
      searchPlaceholder: 'Ism, @username bo‘yicha qidirish...',
      emptyClients: 'Hozircha ulangan ishtirokchilar yo‘q',
      emptyFilter: 'Filtr bo‘yicha hech kim topilmadi',
      emptyHint: 'Ishtirokchilarga taklif kodingizni yoki havolani yuboring:',
      statusNone: '🔴 Bugun kiritmagan',
      statusLow: '🟡 Kam yozuv',
      statusOnTrack: '🟢 Me’yorda',
      statusOver: '🟠 Oshib ketgan',
      weightLabel: 'Vazn:',
      heightLabel: 'Bo‘y:',
      fromStart: 'boshidan',
      mealsCount: 'Ovqatlar soni:',
      kg: 'kg',
      cm: 'sm',
      kcal: 'kkal',
      daysShort: 'kun',
      streakBadge: 'kun ketma-ket',
      allClients: 'Barcha ishtirokchilar',
      remindOne: 'Eslatish',
      loadingCard: 'Ma’lumotlar yuklanmoqda...',
      goalNotSet: 'Maqsad belgilanmagan',
      normLabel: 'Me’yor:',
      saveGoalTitle: 'Me’yorni saqlash',
      editGoalTitle: 'Kunlik kaloriya me’yorini o‘zgartirish',
      weightHistoryTitle: 'Vazn dinamikasi va tarixi',
      weightHistoryEmpty: 'Vazn o‘lchovlari tarixi hozircha bo‘sh',
      mealsForDayTitle: 'Kunlik ovqatlanish',
      loadingMeals: 'Ovqatlar yuklanmoqda...',
      calories: 'Kaloriya',
      protein: 'Oqsil',
      fat: 'Yog‘',
      carbs: 'Uglevod',
      gram: 'g',
      noMealsForDate: 'uchun ovqat yozuvlari topilmadi',
      portion: 'Porsiya:',
      commentTitle: 'Trener izohi',
      commentPlaceholder:
        'Maqtov yoki maslahat yozing — ishtirokchiga Telegramda xabar boradi...',
      sendBtn: 'Yuborish',
      mealLabels: {
        BREAKFAST: 'Nonushta',
        LUNCH: 'Tushlik',
        DINNER: 'Kechki ovqat',
        SNACK: 'Perekus',
      } as Record<string, string>,
      goalLabels: {
        LOSE_WEIGHT: 'Vazn tashlash',
        MAINTAIN: 'Vaznni saqlash',
        GAIN_WEIGHT: 'Vazn olish',
      } as Record<string, string>,
      errLoadTrainer: 'Trener ma’lumotlarini yuklab bo‘lmadi',
      errLoadClient: 'Ishtirokchi ma’lumotlarini yuklashda xatolik',
      errLoadMeals: 'Tanlangan sana uchun ovqatlarni yuklab bo‘lmadi',
      errCodeRegen: 'Kodni yangilashda xatolik',
      errRemindAll: 'Eslatmalarni yuborib bo‘lmadi',
      msgRemindedAll: 'Eslatmalar yuborildi:',
      ofText: 'dan',
      msgRemindedOne: 'Eslatma yuborildi:',
      errTgSend: 'Telegramga yuborib bo‘lmadi',
      errNoTg: 'Ishtirokchida Telegram ulanmagan',
      msgNoteTg: 'Izoh saqlandi va Telegramga yuborildi!',
      msgNoteSaved: 'Izoh saqlandi!',
      errNoteSend: 'Izohni yuborib bo‘lmadi',
      errGoalRange: 'Me’yorni 1000 dan 6000 kkal gacha kiriting',
      msgGoalUpdated: 'Me’yor yangilandi:',
      errGoalSave: 'Me’yorni saqlashda xatolik',
    };
  }

  if (locale === 'en') {
    return {
      dateLocale: 'en-US',
      loadingTrainer: 'Loading trainer dashboard...',
      accessDeniedTitle: 'Trainers Only',
      accessDeniedDesc:
        'Your account does not have the TRAINER role. Ask an administrator to grant trainer access in the Admin panel.',
      backHome: 'Back to Home',
      title: 'Trainer Dashboard',
      subtitle: 'Monitor client meals, calories, and weight progress',
      refresh: 'Refresh',
      remindMissingBtn: 'Remind missing',
      sending: 'Sending...',
      inviteTitle: 'Your invite code for clients',
      inviteHint:
        'Clients enter this code in their Profile (or open the invite link) to connect with you.',
      copyCode: 'Copy code',
      regenCode: 'Regenerate code',
      copyLink: 'Copy invite link',
      codeCopied: 'Code copied!',
      linkCopied: 'Invite link copied!',
      newCodeMsg: 'New code:',
      total: 'Total',
      ate: 'Logged',
      notEaten: 'Missing',
      filterAll: 'All',
      filterNone: '🔴 No meals today',
      filterOnTrack: '🟢 On track',
      filterOver: '🟠 Over limit',
      filterStar: '⭐ Star clients',
      filterMotivate: '⚠️ Needs motivation',
      badgeStar: '⭐ Great job!',
      badgeLateNight: '🌙 Late-night eater',
      badgeJunk: '🍦 Sweets/Fast food',
      badgeOverStreak: '⚠️ Over limit streak',
      praiseBtn: 'Praise',
      praiseSent: 'Praise sent via Telegram to',
      tgLinkBtn: 'Telegram Bot Link',
      searchPlaceholder: 'Search by name, @username...',
      emptyClients: 'No connected clients yet',
      emptyFilter: 'No clients match this filter',
      emptyHint: 'Share your invite code or link with clients:',
      statusNone: '🔴 No meals today',
      statusLow: '🟡 Low intake',
      statusOnTrack: '🟢 On track',
      statusOver: '🟠 Over limit',
      weightLabel: 'Weight:',
      heightLabel: 'Height:',
      fromStart: 'since start',
      mealsCount: 'Meals:',
      kg: 'kg',
      cm: 'cm',
      kcal: 'kcal',
      daysShort: 'd',
      streakBadge: 'day streak',
      allClients: 'All clients',
      remindOne: 'Remind',
      loadingCard: 'Loading profile...',
      goalNotSet: 'Goal not set',
      normLabel: 'Goal:',
      saveGoalTitle: 'Save goal',
      editGoalTitle: 'Edit daily calorie goal',
      weightHistoryTitle: 'Weight Trend & History',
      weightHistoryEmpty: 'No weight logs yet',
      mealsForDayTitle: 'Daily Meals',
      loadingMeals: 'Loading meals...',
      calories: 'Calories',
      protein: 'Protein',
      fat: 'Fat',
      carbs: 'Carbs',
      gram: 'g',
      noMealsForDate: 'has no logged meals',
      portion: 'Portion:',
      commentTitle: 'Trainer Feedback for',
      commentPlaceholder:
        'Write encouragement or advice — client gets a Telegram push...',
      sendBtn: 'Send',
      mealLabels: {
        BREAKFAST: 'Breakfast',
        LUNCH: 'Lunch',
        DINNER: 'Dinner',
        SNACK: 'Snack',
      } as Record<string, string>,
      goalLabels: {
        LOSE_WEIGHT: 'Lose weight',
        MAINTAIN: 'Maintain',
        GAIN_WEIGHT: 'Gain weight',
      } as Record<string, string>,
      errLoadTrainer: 'Failed to load trainer data',
      errLoadClient: 'Failed to load client details',
      errLoadMeals: 'Failed to load meals for selected date',
      errCodeRegen: 'Failed to regenerate code',
      errRemindAll: 'Failed to send reminders',
      msgRemindedAll: 'Reminders sent:',
      ofText: 'of',
      msgRemindedOne: 'Reminder sent to',
      errTgSend: 'Failed to send via Telegram',
      errNoTg: 'Client has no Telegram linked',
      msgNoteTg: 'Note saved and sent via Telegram!',
      msgNoteSaved: 'Note saved!',
      errNoteSend: 'Failed to send note',
      errGoalRange: 'Enter a goal between 1000 and 6000 kcal',
      msgGoalUpdated: 'Goal updated:',
      errGoalSave: 'Failed to save goal',
    };
  }

  // Default: ru
  return {
    dateLocale: 'ru-RU',
    loadingTrainer: 'Загрузка панели тренера...',
    accessDeniedTitle: 'Доступ только для тренеров',
    accessDeniedDesc:
      'У вашего аккаунта нет роли TRAINER. Попросите администратора выдать вам права тренера в панели Admin.',
    backHome: 'На главную',
    title: 'Кабинет тренера',
    subtitle: 'Контроль питания, калорий и прогресса веса ваших участниц',
    refresh: 'Обновить',
    remindMissingBtn: 'Напомнить не евшим',
    sending: 'Отправка...',
    inviteTitle: 'Ваш инвайт-код для участниц',
    inviteHint:
      'Участница вводит этот код в своём Профиле (или переходит по ссылке) и появляется у вас.',
    copyCode: 'Скопировать код',
    regenCode: 'Сгенерировать новый код',
    copyLink: 'Скопировать ссылку',
    codeCopied: 'Код скопирован!',
    linkCopied: 'Ссылка-приглашение скопирована!',
    newCodeMsg: 'Новый код:',
    total: 'Всего',
    ate: 'Ели',
    notEaten: 'Не ели',
    filterAll: 'Все',
    filterNone: '🔴 Не ели сегодня',
    filterOnTrack: '🟢 В норме',
    filterOver: '🟠 Перебор',
    filterStar: '⭐ Молодцы',
    filterMotivate: '⚠️ Мотивировать',
    badgeStar: '⭐ Молодец!',
    badgeLateNight: '🌙 Ест ночью',
    badgeJunk: '🍦 Сладкое/фастфуд',
    badgeOverStreak: '⚠️ Частый перебор',
    praiseBtn: 'Похвалить',
    praiseSent: 'Похвала отправлена в Telegram:',
    tgLinkBtn: 'Telegram ссылка',
    searchPlaceholder: 'Поиск по имени, @username...',
    emptyClients: 'Пока нет подключённых участниц',
    emptyFilter: 'Никого не найдено по фильтру',
    emptyHint: 'Отправьте ваш инвайт-код или ссылку-приглашение участницам:',
    statusNone: '🔴 Не ела сегодня',
    statusLow: '🟡 Мало записей',
    statusOnTrack: '🟢 В норме',
    statusOver: '🟠 Перебор',
    weightLabel: 'Вес:',
    heightLabel: 'Рост:',
    fromStart: 'от старта',
    mealsCount: 'Приёмов пищи:',
    kg: 'кг',
    cm: 'см',
    kcal: 'ккал',
    daysShort: 'дн.',
    streakBadge: 'дн. подряд',
    allClients: 'Все участники',
    remindOne: 'Напомнить',
    loadingCard: 'Загрузка карточки...',
    goalNotSet: 'Цель не задана',
    normLabel: 'Норма:',
    saveGoalTitle: 'Сохранить норму',
    editGoalTitle: 'Изменить дневную норму калорий',
    weightHistoryTitle: 'Динамика и история веса',
    weightHistoryEmpty: 'История замеров веса пока пуста',
    mealsForDayTitle: 'Рацион за день',
    loadingMeals: 'Загрузка приёмов пищи...',
    calories: 'Калории',
    protein: 'Белки',
    fat: 'Жиры',
    carbs: 'Углеводы',
    gram: 'г',
    noMealsForDate: 'приёмов пищи не найдено',
    portion: 'Порция:',
    commentTitle: 'Комментарий тренера за',
    commentPlaceholder:
      'Напишите похвалу или совет — участнице придёт пуш в Telegram...',
    sendBtn: 'Отправить',
    mealLabels: {
      BREAKFAST: 'Завтрак',
      LUNCH: 'Обед',
      DINNER: 'Ужин',
      SNACK: 'Перекус',
    } as Record<string, string>,
    goalLabels: {
      LOSE_WEIGHT: 'Похудение',
      MAINTAIN: 'Поддержание',
      GAIN_WEIGHT: 'Набор веса',
    } as Record<string, string>,
    errLoadTrainer: 'Не удалось загрузить данные тренера',
    errLoadClient: 'Ошибка загрузки данных участника',
    errLoadMeals: 'Не удалось загрузить рацион за выбранную дату',
    errCodeRegen: 'Ошибка обновления кода',
    errRemindAll: 'Не удалось отправить напоминания',
    msgRemindedAll: 'Напоминания отправлены:',
    ofText: 'из',
    msgRemindedOne: 'Напоминание отправлено для',
    errTgSend: 'Не удалось отправить в Telegram',
    errNoTg: 'У участницы не привязан Telegram-бот',
    msgNoteTg: 'Комментарий сохранён и отправлен в Telegram!',
    msgNoteSaved: 'Комментарий сохранён!',
    errNoteSend: 'Не удалось отправить комментарий',
    errGoalRange: 'Укажите норму от 1000 до 6000 ккал',
    msgGoalUpdated: 'Норма обновлена:',
    errGoalSave: 'Ошибка сохранения нормы',
  };
}

export default function TrainerPage() {
  const { user, isLoading: authLoading } = useAuth();
  const params = useParams();
  const locale = (params?.locale as string) || 'uz';
  const tr = getTrainerText(locale);

  const [trainer, setTrainer] = useState<TrainerProfile | null>(null);
  const [clients, setClients] = useState<ClientSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [accessDenied, setAccessDenied] = useState(false);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'NONE' | 'ON_TRACK' | 'OVER' | 'STAR' | 'MOTIVATE'>('ALL');
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [isRemindingAll, setIsRemindingAll] = useState(false);

  // Selected client detail state
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [clientDetails, setClientDetails] = useState<ClientDetails | null>(null);
  const [selectedDate, setSelectedDate] = useState<string>(getTodayStr());
  const [clientMeals, setClientMeals] = useState<ClientMealsResponse | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [isLoadingMeals, setIsLoadingMeals] = useState(false);
  const [zoomImage, setZoomImage] = useState<string | null>(null);

  // Trainer feedback note & manual goal state
  const [noteInput, setNoteInput] = useState('');
  const [isSendingNote, setIsSendingNote] = useState(false);
  const [isEditingGoal, setIsEditingGoal] = useState(false);
  const [goalInput, setGoalInput] = useState('');
  const [isSavingGoal, setIsSavingGoal] = useState(false);
  const [weeklyAiReview, setWeeklyAiReview] = useState<{
    avgCalories: number;
    avgProtein: number;
    mealsCount: number;
    activeDays: number;
    review: string;
  } | null>(null);
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);

  const loadTrainerData = useCallback(async () => {
    setIsLoading(true);
    try {
      const sp =
        typeof window !== 'undefined'
          ? new URLSearchParams(window.location.search)
          : null;
      const targetTrainerId = sp?.get('trainerId') || undefined;

      const [meRes, clientsRes] = await Promise.all([
        api.get<TrainerProfile>('/trainer/me', {
          params: targetTrainerId ? { trainerId: targetTrainerId } : undefined,
        }),
        api.get<ClientSummary[]>('/trainer/clients', {
          params: targetTrainerId ? { trainerId: targetTrainerId } : undefined,
        }),
      ]);
      setTrainer(meRes.data);
      setClients(clientsRes.data);
      setAccessDenied(false);

      const initialClientId = sp?.get('clientId');
      if (initialClientId) {
        const today = getTodayStr();
        setSelectedClientId(initialClientId);
        setSelectedDate(today);
        api
          .get<ClientDetails>(`/trainer/clients/${initialClientId}`)
          .then((r) => setClientDetails(r.data))
          .catch(() => {});
        api
          .get<ClientMealsResponse>(`/trainer/clients/${initialClientId}/meals`, {
            params: { date: today },
          })
          .then((r) => setClientMeals(r.data))
          .catch(() => {});
      }
    } catch (err: any) {
      if (err?.response?.status === 403 || err?.response?.status === 401) {
        setAccessDenied(true);
      } else {
        toast.error(tr.errLoadTrainer);
      }
    } finally {
      setIsLoading(false);
    }
  }, [tr.errLoadTrainer]);

  useEffect(() => {
    if (!authLoading) {
      loadTrainerData();
    }
  }, [authLoading, loadTrainerData]);

  const loadClientDetail = useCallback(async (clientId: string, date: string) => {
    setIsLoadingDetail(true);
    setIsLoadingMeals(true);
    try {
      const [detailRes, mealsRes] = await Promise.all([
        api.get<ClientDetails>(`/trainer/clients/${clientId}`),
        api.get<ClientMealsResponse>(`/trainer/clients/${clientId}/meals`, {
          params: { date },
        }),
      ]);
      setClientDetails(detailRes.data);
      setClientMeals(mealsRes.data);
      setGoalInput(String(detailRes.data.profile?.dailyCalorieGoal ?? 2000));
    } catch {
      toast.error(tr.errLoadClient);
    } finally {
      setIsLoadingDetail(false);
      setIsLoadingMeals(false);
    }
  }, [tr.errLoadClient]);

  const handleOpenClient = (clientId: string) => {
    const today = getTodayStr();
    setSelectedClientId(clientId);
    setSelectedDate(today);
    setIsEditingGoal(false);
    setNoteInput('');
    setWeeklyAiReview(null);
    loadClientDetail(clientId, today);
  };

  const handleGenerateWeeklyAi = async (sendToTelegram: boolean) => {
    if (!selectedClientId) return;
    setIsGeneratingAi(true);
    try {
      const { data } = await api.post(
        `/trainer/clients/${selectedClientId}/weekly-ai`,
        { locale, sendToTelegram },
      );
      setWeeklyAiReview(data);
      if (sendToTelegram && data.notifiedTelegram) {
        toast.success(
          locale === 'ru'
            ? 'AI-итог недели отправлен в Telegram!'
            : locale === 'uz'
              ? 'Haftalik AI-hisobot Telegramga yuborildi!'
              : 'Weekly AI summary sent to Telegram!',
        );
      }
    } catch {
      toast.error(
        locale === 'ru'
          ? 'Не удалось сгенерировать AI-итог'
          : locale === 'uz'
            ? 'AI-hisobotni yaratib bo‘lmadi'
            : 'Failed to generate AI summary',
      );
    } finally {
      setIsGeneratingAi(false);
    }
  };

  const handleChangeDate = async (newDate: string) => {
    if (!selectedClientId) return;
    setSelectedDate(newDate);
    setIsLoadingMeals(true);
    try {
      const { data } = await api.get<ClientMealsResponse>(
        `/trainer/clients/${selectedClientId}/meals`,
        { params: { date: newDate } },
      );
      setClientMeals(data);
    } catch {
      toast.error(tr.errLoadMeals);
    } finally {
      setIsLoadingMeals(false);
    }
  };

  const handleCopyCode = () => {
    if (!trainer?.inviteCode) return;
    navigator.clipboard.writeText(trainer.inviteCode);
    toast.success(`${tr.codeCopied} (${trainer.inviteCode})`);
  };

  const handleCopyInviteLink = () => {
    if (!trainer?.inviteCode || typeof window === 'undefined') return;
    const url = `${window.location.origin}/${locale}/dashboard?invite=${trainer.inviteCode}`;
    navigator.clipboard.writeText(url);
    toast.success(tr.linkCopied);
  };

  const handleCopyTgInviteLink = () => {
    if (!trainer?.inviteCode) return;
    const url = `https://t.me/Calofit_app_bot?start=${trainer.inviteCode}`;
    navigator.clipboard.writeText(url);
    toast.success(`Telegram: ${url}`);
  };

  const handleRegenerateCode = async () => {
    setIsRegenerating(true);
    try {
      const { data } = await api.post<{ inviteCode: string }>('/trainer/invite-code/regenerate');
      setTrainer((prev) => (prev ? { ...prev, inviteCode: data.inviteCode } : prev));
      toast.success(`${tr.newCodeMsg} ${data.inviteCode}`);
    } catch {
      toast.error(tr.errCodeRegen);
    } finally {
      setIsRegenerating(false);
    }
  };

  const handleRemindAllMissing = async () => {
    setIsRemindingAll(true);
    try {
      const { data } = await api.post<{ totalMissing: number; sentCount: number }>(
        '/trainer/remind-missing',
      );
      toast.success(`${tr.msgRemindedAll} ${data.sentCount} ${tr.ofText} ${data.totalMissing}`);
    } catch {
      toast.error(tr.errRemindAll);
    } finally {
      setIsRemindingAll(false);
    }
  };

  const handleRemindSingle = async (
    e: React.MouseEvent,
    clientId: string,
    name: string,
  ) => {
    e.stopPropagation();
    try {
      const { data } = await api.post<{ sent: boolean }>(
        `/trainer/clients/${clientId}/remind`,
      );
      if (data.sent) {
        toast.success(`${tr.msgRemindedOne} ${name}`);
      } else {
        toast.error(tr.errTgSend);
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || tr.errNoTg);
    }
  };

  const handlePraiseSingle = async (
    e: React.MouseEvent,
    clientId: string,
    name: string,
  ) => {
    e.stopPropagation();
    try {
      const { data } = await api.post<{ sent: boolean }>(
        `/trainer/clients/${clientId}/praise`,
      );
      if (data.sent) {
        toast.success(`${tr.praiseSent} ${name}`);
      } else {
        toast.error(tr.errTgSend);
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || tr.errNoTg);
    }
  };

  const handleSendNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClientId || !noteInput.trim()) return;
    setIsSendingNote(true);
    try {
      const { data } = await api.post<{
        note: TrainerNoteItem;
        notifiedTelegram: boolean;
      }>(`/trainer/clients/${selectedClientId}/notes`, {
        date: selectedDate,
        message: noteInput.trim(),
      });
      setClientMeals((prev) =>
        prev ? { ...prev, notes: [data.note, ...(prev.notes || [])] } : prev,
      );
      setNoteInput('');
      toast.success(data.notifiedTelegram ? tr.msgNoteTg : tr.msgNoteSaved);
    } catch (err: any) {
      toast.error(
        err?.response?.data?.message ||
          err?.message ||
          tr.errNoteSend,
      );
    } finally {
      setIsSendingNote(false);
    }
  };

  const handleSaveGoal = async () => {
    if (!selectedClientId) return;
    const val = Number(goalInput);
    if (!val || val < 1000 || val > 6000) {
      toast.error(tr.errGoalRange);
      return;
    }
    setIsSavingGoal(true);
    try {
      const { data } = await api.patch<{ dailyCalorieGoal: number }>(
        `/trainer/clients/${selectedClientId}/goal`,
        { dailyCalorieGoal: val },
      );
      setClientDetails((prev) =>
        prev && prev.profile
          ? {
              ...prev,
              profile: { ...prev.profile, dailyCalorieGoal: data.dailyCalorieGoal },
            }
          : prev,
      );
      setClientMeals((prev) =>
        prev ? { ...prev, dailyCalorieGoal: data.dailyCalorieGoal } : prev,
      );
      setIsEditingGoal(false);
      toast.success(`${tr.msgGoalUpdated} ${data.dailyCalorieGoal} ${tr.kcal}`);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || tr.errGoalSave);
    } finally {
      setIsSavingGoal(false);
    }
  };

  if (authLoading || isLoading) {
    return (
      <main className="min-h-screen flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 text-slate-500 dark:text-slate-400">
          <RefreshCw className="w-7 h-7 animate-spin text-indigo-500" />
          <p className="text-sm font-semibold">{tr.loadingTrainer}</p>
        </div>
      </main>
    );
  }

  if (accessDenied) {
    return (
      <main className="min-h-screen flex items-center justify-center p-6">
        <div className="glass max-w-md w-full p-8 rounded-3xl text-center space-y-4 dark:bg-slate-900/60 dark:border-slate-800">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-500/10 flex items-center justify-center text-rose-500">
            <AlertCircle size={28} />
          </div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white">
            {tr.accessDeniedTitle}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            {tr.accessDeniedDesc} ({user?.email || '—'})
          </p>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 text-white text-xs font-bold hover:bg-emerald-600 transition-all"
          >
            <ArrowLeft size={14} />
            {tr.backHome}
          </Link>
        </div>
      </main>
    );
  }

  // ─── Client Detail View ─────────────────────────────────────
  if (selectedClientId) {
    return (
      <main className="min-h-screen max-w-5xl mx-auto p-4 sm:p-6 pb-20 space-y-6">
        <div className="flex items-center justify-between gap-3">
          <button
            onClick={() => {
              setSelectedClientId(null);
              setClientDetails(null);
              setClientMeals(null);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all cursor-pointer"
          >
            <ChevronLeft size={16} />
            {tr.allClients}
          </button>

          <div className="flex items-center gap-2">
            {clientDetails?.hasTelegram && (
              <button
                onClick={(e) =>
                  handleRemindSingle(e, clientDetails.id, clientDetails.name)
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20 text-xs font-bold hover:bg-amber-500/20 transition-all cursor-pointer"
              >
                <Bell size={13} />
                {tr.remindOne}
              </button>
            )}
            {clientDetails?.telegramUsername && (
              <a
                href={`https://t.me/${clientDetails.telegramUsername}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20 text-xs font-bold hover:bg-sky-500/20 transition-all"
              >
                <MessageCircle size={14} />
                @{clientDetails.telegramUsername}
              </a>
            )}
          </div>
        </div>

        {isLoadingDetail && !clientDetails ? (
          <div className="p-12 text-center text-slate-400 text-sm">{tr.loadingCard}</div>
        ) : clientDetails && (
          <>
            {/* Client Profile Header Card */}
            <div className="glass p-6 rounded-3xl dark:bg-slate-900/60 dark:border-slate-800 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h1 className="text-2xl font-black text-slate-900 dark:text-white">
                      {clientDetails.name}
                    </h1>
                    {(clientDetails.streakDays ?? 0) > 0 && (
                      <span className="px-2.5 py-1 rounded-xl bg-orange-500/10 text-orange-600 dark:text-orange-400 border border-orange-500/20 text-xs font-extrabold">
                        🔥 {clientDetails.streakDays} {tr.streakBadge}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {clientDetails.email} ·{' '}
                    {clientDetails.profile?.goal
                      ? tr.goalLabels[clientDetails.profile.goal]
                      : tr.goalNotSet}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="px-3.5 py-2 rounded-2xl bg-slate-100 dark:bg-slate-800/80 text-xs font-bold flex items-center gap-1.5">
                    <Ruler size={14} className="text-indigo-500" />
                    <span>{clientDetails.profile?.heightCm ?? '—'} {tr.cm}</span>
                  </div>
                  <div className="px-3.5 py-2 rounded-2xl bg-slate-100 dark:bg-slate-800/80 text-xs font-bold flex items-center gap-1.5">
                    <Scale size={14} className="text-emerald-500" />
                    <span>{clientDetails.profile?.weightKg ?? '—'} {tr.kg}</span>
                  </div>
                  {clientDetails.profile?.targetWeightKg && (
                    <div className="px-3.5 py-2 rounded-2xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 border border-indigo-500/20 text-xs font-bold flex items-center gap-1.5">
                      <span>🎯 {clientDetails.profile.targetWeightKg} {tr.kg}</span>
                    </div>
                  )}

                  {isEditingGoal ? (
                    <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-2xl bg-amber-500/10 border border-amber-500/30">
                      <input
                        type="number"
                        min={1000}
                        max={6000}
                        value={goalInput}
                        onChange={(e) => setGoalInput(e.target.value)}
                        className="w-20 px-2 py-1 rounded-lg bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-white border border-amber-300 dark:border-amber-700"
                      />
                      <button
                        onClick={handleSaveGoal}
                        disabled={isSavingGoal}
                        className="p-1.5 rounded-lg bg-emerald-500 text-white hover:bg-emerald-600 cursor-pointer disabled:opacity-50"
                        title={tr.saveGoalTitle}
                      >
                        <Check size={13} />
                      </button>
                      <button
                        onClick={() => setIsEditingGoal(false)}
                        className="p-1.5 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                      >
                        <X size={13} />
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => setIsEditingGoal(true)}
                      className="px-3.5 py-2 rounded-2xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 text-xs font-bold flex items-center gap-1.5 border border-amber-500/20 cursor-pointer transition-all"
                      title={tr.editGoalTitle}
                    >
                      <Flame size={14} />
                      <span>{tr.normLabel} {clientDetails.profile?.dailyCalorieGoal ?? 2000} {tr.kcal}</span>
                      <Edit3 size={12} className="opacity-70" />
                    </button>
                  )}
                </div>
              </div>

              {/* Weight History Chart + Strip */}
              <div className="pt-4 border-t border-gray-200/50 dark:border-slate-800 space-y-3">
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Scale size={14} className="text-emerald-500" />
                  {tr.weightHistoryTitle} ({clientDetails.weightHistory.length})
                </h2>

                <WeightChart data={clientDetails.weightHistory} />

                {clientDetails.weightHistory.length === 0 ? (
                  <p className="text-xs text-slate-400">{tr.weightHistoryEmpty}</p>
                ) : (
                  <div className="flex gap-2.5 overflow-x-auto pb-2">
                    {clientDetails.weightHistory.map((w, idx) => {
                      const prev = clientDetails.weightHistory[idx + 1];
                      const diff = prev ? Math.round((w.weightKg - prev.weightKg) * 10) / 10 : 0;
                      return (
                        <div
                          key={w.id}
                          className="shrink-0 px-3.5 py-2.5 rounded-2xl bg-white/80 dark:bg-slate-950/60 border border-gray-200/70 dark:border-slate-800 min-w-[115px]"
                        >
                          <p className="text-[10px] text-slate-400 font-semibold">
                            {new Date(w.recordedAt).toLocaleDateString(tr.dateLocale, {
                              day: '2-digit',
                              month: 'short',
                            })}
                          </p>
                          <p className="text-sm font-black text-slate-900 dark:text-white mt-0.5">
                            {w.weightKg} {tr.kg}
                          </p>
                          {diff !== 0 && (
                            <p
                              className={`text-[10px] font-bold flex items-center gap-0.5 mt-0.5 ${
                                diff < 0 ? 'text-emerald-500' : 'text-rose-500'
                              }`}
                            >
                              {diff < 0 ? <TrendingDown size={11} /> : <TrendingUp size={11} />}
                              {diff > 0 ? `+${diff}` : diff} {tr.kg}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Private Progress Photos ("До / После") */}
              {clientDetails.progressPhotos && clientDetails.progressPhotos.length > 0 && (
                <div className="pt-4 border-t border-gray-200/50 dark:border-slate-800 space-y-2.5">
                  <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    📸 {locale === 'ru' ? 'Фото-прогресс (До / После)' : locale === 'uz' ? 'Progress rasmlari (Oldin / Keyin)' : 'Progress Photos'} ({clientDetails.progressPhotos.length})
                  </h2>
                  <div className="flex gap-3 overflow-x-auto pb-1">
                    {clientDetails.progressPhotos.map((ph) => (
                      <button
                        key={ph.id}
                        type="button"
                        onClick={() => setZoomImage(ph.imageUrl)}
                        className="relative shrink-0 w-24 h-28 rounded-2xl overflow-hidden border border-gray-200 dark:border-slate-800 cursor-pointer hover:opacity-90 transition-opacity"
                      >
                        <img src={ph.imageUrl} alt="Progress" className="w-full h-full object-cover" />
                        <div className="absolute bottom-0 inset-x-0 bg-black/65 text-[10px] text-white text-center py-0.5 font-bold">
                          {ph.weightKg ? `${ph.weightKg} ${tr.kg}` : ''} · {new Date(ph.takenAt).toLocaleDateString(tr.dateLocale, { day: '2-digit', month: '2-digit' })}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Weekly AI Review Generator */}
              <div className="pt-4 border-t border-gray-200/50 dark:border-slate-800 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h2 className="text-xs font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                    <Sparkles size={14} />
                    {locale === 'ru' ? 'Персональный AI-итог недели' : locale === 'uz' ? 'Haftalik shaxsiy AI-hisobot' : 'Weekly AI Summary'}
                  </h2>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleGenerateWeeklyAi(false)}
                      disabled={isGeneratingAi}
                      className="px-3 py-1.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                    >
                      {isGeneratingAi ? '...' : locale === 'ru' ? '🧠 Сгенерировать' : locale === 'uz' ? '🧠 Yaratish' : '🧠 Generate'}
                    </button>
                    {clientDetails.hasTelegram && (
                      <button
                        type="button"
                        onClick={() => handleGenerateWeeklyAi(true)}
                        disabled={isGeneratingAi}
                        className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                      >
                        {locale === 'ru' ? '📩 Отправить в TG' : locale === 'uz' ? '📩 TG ga yuborish' : '📩 Send to TG'}
                      </button>
                    )}
                  </div>
                </div>
                {weeklyAiReview && (
                  <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-slate-800 dark:text-slate-200 space-y-2">
                    <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                      {weeklyAiReview.avgCalories} {tr.kcal}/д · {weeklyAiReview.avgProtein}{tr.gram} белка · {weeklyAiReview.mealsCount} приёмов за {weeklyAiReview.activeDays} дн.
                    </p>
                    <p className="leading-relaxed whitespace-pre-line">{weeklyAiReview.review}</p>
                  </div>
                )}
              </div>
            </div>

            {/* 7-Day Selector & Custom Date */}
            <div className="glass p-5 rounded-3xl dark:bg-slate-900/60 dark:border-slate-800 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Calendar size={16} className="text-indigo-500" />
                  {tr.mealsForDayTitle}
                </h2>
                <input
                  type="date"
                  value={selectedDate}
                  max={getTodayStr()}
                  onChange={(e) => e.target.value && handleChangeDate(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-white cursor-pointer"
                />
              </div>

              {/* 7-day quick pills */}
              <div className="grid grid-cols-7 gap-1.5">
                {clientDetails.weeklySummary.map((d) => {
                  const isActive = d.date === selectedDate;
                  const dt = new Date(`${d.date}T12:00:00`);
                  const dayLabel = dt.toLocaleDateString(tr.dateLocale, { weekday: 'short' });
                  const numLabel = dt.toLocaleDateString(tr.dateLocale, { day: '2-digit', month: '2-digit' });
                  return (
                    <button
                      key={d.date}
                      onClick={() => handleChangeDate(d.date)}
                      className={`p-2 rounded-2xl text-center border transition-all cursor-pointer ${
                        isActive
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-md'
                          : 'bg-white/70 dark:bg-slate-950/50 border-gray-200/70 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-indigo-400'
                      }`}
                    >
                      <p className={`text-[10px] uppercase font-bold ${isActive ? 'text-indigo-100' : 'text-slate-400'}`}>
                        {dayLabel}
                      </p>
                      <p className="text-xs font-black mt-0.5">{numLabel}</p>
                      <p className={`text-[10px] font-bold mt-1 ${isActive ? 'text-white' : d.mealsCount > 0 ? 'text-emerald-500' : 'text-slate-400'}`}>
                        {d.calories > 0 ? `${d.calories}` : '—'}
                      </p>
                    </button>
                  );
                })}
              </div>

              {/* Meals List for Selected Date */}
              {isLoadingMeals ? (
                <div className="py-10 text-center text-xs text-slate-400">{tr.loadingMeals}</div>
              ) : clientMeals && (
                <div className="space-y-4 pt-2">
                  {/* Day Summary Banner */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/20">
                      <p className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 uppercase">{tr.calories}</p>
                      <p className="text-base font-black text-slate-900 dark:text-white">
                        {clientMeals.summary.totalCalories} / {clientMeals.dailyCalorieGoal}
                      </p>
                    </div>
                    <div className="p-3 rounded-2xl bg-blue-500/10 border border-blue-500/20">
                      <p className="text-[10px] font-bold text-blue-600 dark:text-blue-400 uppercase">{tr.protein}</p>
                      <p className="text-base font-black text-slate-900 dark:text-white">{clientMeals.summary.totalProtein} {tr.gram}</p>
                    </div>
                    <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20">
                      <p className="text-[10px] font-bold text-amber-600 dark:text-amber-400 uppercase">{tr.fat}</p>
                      <p className="text-base font-black text-slate-900 dark:text-white">{clientMeals.summary.totalFat} {tr.gram}</p>
                    </div>
                    <div className="p-3 rounded-2xl bg-purple-500/10 border border-purple-500/20">
                      <p className="text-[10px] font-bold text-purple-600 dark:text-purple-400 uppercase">{tr.carbs}</p>
                      <p className="text-base font-black text-slate-900 dark:text-white">{clientMeals.summary.totalCarbs} {tr.gram}</p>
                    </div>
                  </div>

                  {clientMeals.logs.length === 0 ? (
                    <div className="p-8 rounded-2xl bg-slate-50 dark:bg-slate-950/40 text-center text-xs text-slate-400">
                      {selectedDate} — {tr.noMealsForDate}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {clientMeals.logs.map((log) => (
                        <div
                          key={log.id}
                          className="p-4 rounded-2xl bg-white/80 dark:bg-slate-950/60 border border-gray-200/70 dark:border-slate-800 flex flex-col sm:flex-row gap-4"
                        >
                          {log.imageUrl && (
                            <button
                              type="button"
                              onClick={() => setZoomImage(log.imageUrl)}
                              className="w-24 h-24 rounded-xl overflow-hidden shrink-0 border border-gray-200 dark:border-slate-800 cursor-pointer hover:opacity-90 transition-opacity"
                            >
                              <img
                                src={log.imageUrl}
                                alt={log.foodName}
                                className="w-full h-full object-cover"
                              />
                            </button>
                          )}

                          <div className="flex-1 min-w-0 space-y-1.5">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <div className="flex items-center gap-2">
                                <span className="text-base">{MEAL_EMOJI[log.mealType] || '🍽️'}</span>
                                <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                  {tr.mealLabels[log.mealType] || log.mealType}
                                </span>
                                <span className="text-[11px] font-semibold text-slate-400 flex items-center gap-1">
                                  <Clock size={11} />
                                  {new Date(log.loggedAt).toLocaleTimeString(tr.dateLocale, {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })}
                                </span>
                              </div>
                              <span className="text-xs font-black text-rose-600 dark:text-rose-400">
                                🔥 {Math.round(log.calories)} {tr.kcal}
                              </span>
                            </div>

                            <h3 className="text-sm font-black text-slate-900 dark:text-white">
                              {log.foodName}
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {tr.portion} {log.portionSize} · {tr.protein}: {Math.round(log.protein)}{tr.gram} · {tr.fat}: {Math.round(log.fat)}{tr.gram} · {tr.carbs}: {Math.round(log.carbs)}{tr.gram}
                            </p>

                            {log.healthAdvice && (
                              <p className="text-[11px] text-emerald-700 dark:text-emerald-400 bg-emerald-500/5 border border-emerald-500/15 rounded-xl p-2.5 mt-1 flex items-start gap-1.5">
                                <Sparkles size={13} className="shrink-0 mt-0.5" />
                                <span>{log.healthAdvice}</span>
                              </p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Trainer Feedback / Notes Section */}
                  <div className="pt-4 border-t border-gray-200/50 dark:border-slate-800 space-y-3">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-indigo-500 flex items-center gap-1.5">
                      💬 {tr.commentTitle} {selectedDate}
                    </h3>

                    <form onSubmit={handleSendNote} className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={noteInput}
                        onChange={(e) => setNoteInput(e.target.value)}
                        placeholder={tr.commentPlaceholder}
                        className="flex-1 px-4 py-2.5 rounded-xl border border-gray-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                      />
                      <button
                        type="submit"
                        disabled={isSendingNote || !noteInput.trim()}
                        className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-md transition-all active:scale-95 cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5"
                      >
                        <Send size={13} />
                        {isSendingNote ? tr.sending : tr.sendBtn}
                      </button>
                    </form>

                    {clientMeals.notes && clientMeals.notes.length > 0 && (
                      <div className="space-y-2">
                        {clientMeals.notes.map((n) => (
                          <div
                            key={n.id}
                            className="p-3 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 text-xs text-slate-800 dark:text-slate-200 flex items-start justify-between gap-3"
                          >
                            <p className="font-medium">{n.message}</p>
                            <span className="text-[10px] text-slate-400 shrink-0">
                              {new Date(n.createdAt).toLocaleTimeString(tr.dateLocale, {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        {zoomImage && (
          <div
            onClick={() => setZoomImage(null)}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <button
              onClick={() => setZoomImage(null)}
              className="absolute top-4 right-4 p-2 rounded-full bg-white/10 text-white hover:bg-white/20 cursor-pointer"
            >
              <X size={20} />
            </button>
            <img
              src={zoomImage}
              alt="Meal preview"
              className="max-w-full max-h-[85vh] rounded-2xl object-contain"
            />
          </div>
        )}
      </main>
    );
  }

  // ─── Clients List View ──────────────────────────────────────
  const filteredClients = clients.filter((c) => {
    const matchesSearch =
      !search.trim() ||
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.email.toLowerCase().includes(search.toLowerCase()) ||
      (c.telegramUsername || '').toLowerCase().includes(search.toLowerCase());

    const matchesStatus =
      statusFilter === 'ALL'
        ? true
        : statusFilter === 'STAR'
          ? c.behavior?.rating === 'STAR'
          : statusFilter === 'MOTIVATE'
            ? c.behavior?.rating === 'NEEDS_MOTIVATION'
            : c.today.status === statusFilter;

    return matchesSearch && matchesStatus;
  });

  const ateTodayCount = clients.filter((c) => c.today.mealsCount > 0).length;
  const notEatenCount = clients.filter((c) => c.today.mealsCount === 0).length;

  return (
    <main className="min-h-screen max-w-6xl mx-auto p-4 sm:p-6 pb-20 space-y-6">
      {trainer?.isAdminImpersonation && (
        <div className="glass p-3.5 rounded-2xl border border-purple-500/30 bg-purple-500/10 flex items-center justify-between gap-3 text-xs">
          <span className="font-bold text-purple-700 dark:text-purple-300">
            👑 Admin View: {trainer.name} ({trainer.email})
          </span>
          <Link
            href="/admin"
            className="px-3 py-1.5 rounded-xl bg-purple-600 text-white font-bold hover:bg-purple-700 transition-all"
          >
            ← Admin
          </Link>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            href="/dashboard"
            className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all"
          >
            <ArrowLeft size={16} />
          </Link>
          <div>
            <h1 className="text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2">
              🏋️ {tr.title}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {tr.subtitle}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {notEatenCount > 0 && (
            <button
              onClick={handleRemindAllMissing}
              disabled={isRemindingAll}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold shadow-sm transition-all active:scale-95 cursor-pointer disabled:opacity-50"
            >
              <Bell size={14} />
              {isRemindingAll
                ? tr.sending
                : `${tr.remindMissingBtn} (${notEatenCount})`}
            </button>
          )}
          <button
            onClick={loadTrainerData}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw size={14} />
            {tr.refresh}
          </button>
        </div>
      </div>

      {/* Invite Code & Quick Stats */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 glass p-5 rounded-3xl dark:bg-slate-900/60 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-500">
              {tr.inviteTitle}
            </p>
            <div className="flex items-center gap-3">
              <span className="text-2xl font-black tracking-widest text-slate-900 dark:text-white font-mono">
                {trainer?.inviteCode}
              </span>
              <button
                onClick={handleCopyCode}
                className="p-2 rounded-xl bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 cursor-pointer transition-all"
                title={tr.copyCode}
              >
                <Copy size={16} />
              </button>
              <button
                onClick={handleRegenerateCode}
                disabled={isRegenerating}
                className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer transition-all disabled:opacity-50"
                title={tr.regenCode}
              >
                <RefreshCw size={15} className={isRegenerating ? 'animate-spin' : ''} />
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {tr.inviteHint}
            </p>
          </div>

          <div className="flex flex-col gap-2 shrink-0">
            <button
              onClick={handleCopyInviteLink}
              className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-md transition-all active:scale-95 cursor-pointer flex items-center justify-center gap-2"
            >
              <Copy size={14} />
              {tr.copyLink}
            </button>
            <button
              onClick={handleCopyTgInviteLink}
              className="px-4 py-2 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 text-sky-600 dark:text-sky-300 border border-sky-500/30 text-xs font-bold transition-all active:scale-95 cursor-pointer flex items-center justify-center gap-2"
            >
              <MessageCircle size={14} />
              {tr.tgLinkBtn}
            </button>
          </div>
        </div>

        <div className="glass p-5 rounded-3xl dark:bg-slate-900/60 dark:border-slate-800 grid grid-cols-3 gap-2 text-center items-center">
          <div>
            <p className="text-[10px] font-bold text-slate-400 uppercase">{tr.total}</p>
            <p className="text-2xl font-black text-slate-900 dark:text-white mt-0.5">{clients.length}</p>
          </div>
          <div>
            <p className="text-[10px] font-bold text-emerald-500 uppercase">{tr.ate}</p>
            <p className="text-2xl font-black text-emerald-500 mt-0.5">{ateTodayCount}</p>
          </div>
          <div>
            <p className="text-[10px] font-bold text-rose-500 uppercase">{tr.notEaten}</p>
            <p className="text-2xl font-black text-rose-500 mt-0.5">{notEatenCount}</p>
          </div>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          {([
            { id: 'ALL', label: `${tr.filterAll} (${clients.length})` },
            { id: 'NONE', label: `${tr.filterNone} (${notEatenCount})` },
            { id: 'STAR', label: tr.filterStar },
            { id: 'MOTIVATE', label: tr.filterMotivate },
            { id: 'ON_TRACK', label: tr.filterOnTrack },
            { id: 'OVER', label: tr.filterOver },
          ] as const).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                statusFilter === tab.id
                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900'
                  : 'bg-white dark:bg-slate-900 border-gray-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tr.searchPlaceholder}
            className="w-full pl-9 pr-4 py-2 rounded-xl border border-gray-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
          />
        </div>
      </div>

      {/* Clients Grid */}
      {filteredClients.length === 0 ? (
        <div className="glass p-12 rounded-3xl dark:bg-slate-900/60 dark:border-slate-800 text-center space-y-2">
          <Users size={32} className="mx-auto text-slate-300 dark:text-slate-600" />
          <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
            {clients.length === 0 ? tr.emptyClients : tr.emptyFilter}
          </p>
          {clients.length === 0 && (
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              {tr.emptyHint} <b>{trainer?.inviteCode}</b>
            </p>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredClients.map((client) => {
            const pct = Math.min(
              100,
              Math.round((client.today.calories / (client.dailyCalorieGoal || 2000)) * 100),
            );

            return (
              <div
                key={client.id}
                onClick={() => handleOpenClient(client.id)}
                className="glass p-5 rounded-3xl dark:bg-slate-900/60 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-500/60 transition-all cursor-pointer space-y-4 group"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-base font-black text-slate-900 dark:text-white group-hover:text-indigo-500 transition-colors">
                        {client.name}
                      </h3>
                      {(client.streakDays ?? 0) > 0 && (
                        <span className="px-2 py-0.5 rounded-lg bg-orange-500/10 text-orange-600 dark:text-orange-400 text-[10px] font-extrabold">
                          🔥 {client.streakDays} {tr.daysShort}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400">
                      {client.telegramUsername ? `@${client.telegramUsername}` : client.email}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {client.behavior?.rating === 'STAR' && client.hasTelegram && (
                      <button
                        type="button"
                        onClick={(e) => handlePraiseSingle(e, client.id, client.name)}
                        className="px-2 py-1 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 text-[10px] font-bold cursor-pointer"
                        title={tr.praiseBtn}
                      >
                        👏 {tr.praiseBtn}
                      </button>
                    )}

                    {client.today.status === 'NONE' && client.hasTelegram && (
                      <button
                        type="button"
                        onClick={(e) => handleRemindSingle(e, client.id, client.name)}
                        className="p-1.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/20 cursor-pointer"
                        title={tr.remindOne}
                      >
                        <Bell size={13} />
                      </button>
                    )}

                    {client.today.status === 'NONE' && (
                      <span className="px-2.5 py-1 rounded-xl text-[10px] font-extrabold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
                        {tr.statusNone}
                      </span>
                    )}
                    {client.today.status === 'LOW' && (
                      <span className="px-2.5 py-1 rounded-xl text-[10px] font-extrabold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                        {tr.statusLow}
                      </span>
                    )}
                    {client.today.status === 'ON_TRACK' && (
                      <span className="px-2.5 py-1 rounded-xl text-[10px] font-extrabold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center gap-1">
                        <CheckCircle2 size={11} /> {tr.statusOnTrack.replace('🟢 ', '')}
                      </span>
                    )}
                    {client.today.status === 'OVER' && (
                      <span className="px-2.5 py-1 rounded-xl text-[10px] font-extrabold bg-orange-500/10 text-orange-600 dark:text-orange-400 border border-orange-500/20">
                        {tr.statusOver}
                      </span>
                    )}
                  </div>
                </div>

                {/* Weight & Height */}
                <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300 flex-wrap">
                  <span className="font-semibold">
                    {tr.weightLabel} <b>{client.currentWeightKg ?? '—'} {tr.kg}</b>
                  </span>
                  {client.weightDelta !== 0 && (
                    <span
                      className={`font-bold px-2 py-0.5 rounded-lg text-[11px] ${
                        client.weightDelta < 0
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                          : 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {client.weightDelta > 0 ? `+${client.weightDelta}` : client.weightDelta} {tr.kg} {tr.fromStart}
                    </span>
                  )}
                  <span className="text-slate-400">
                    {tr.heightLabel} {client.heightCm ?? '—'} {tr.cm}
                  </span>
                </div>

                {/* Behavior Alerts / Star Badge */}
                {(client.behavior?.rating === 'STAR' || (client.behavior?.alerts?.length ?? 0) > 0) && (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {client.behavior?.rating === 'STAR' && (
                      <span className="px-2 py-0.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 text-[10px] font-extrabold">
                        {tr.badgeStar}
                      </span>
                    )}
                    {client.behavior?.alerts?.includes('LATE_NIGHT') && (
                      <span className="px-2 py-0.5 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 text-[10px] font-extrabold">
                        {tr.badgeLateNight}
                      </span>
                    )}
                    {client.behavior?.alerts?.includes('JUNK_STREAK') && (
                      <span className="px-2 py-0.5 rounded-lg bg-pink-500/10 text-pink-600 dark:text-pink-400 border border-pink-500/20 text-[10px] font-extrabold">
                        {tr.badgeJunk}
                      </span>
                    )}
                    {client.behavior?.alerts?.includes('OVER_STREAK') && (
                      <span className="px-2 py-0.5 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 text-[10px] font-extrabold">
                        {tr.badgeOverStreak}
                      </span>
                    )}
                  </div>
                )}

                {/* Today Progress Bar */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <Utensils size={12} className="text-emerald-500" />
                      {tr.mealsCount} {client.today.mealsCount}
                    </span>
                    <span className="font-black text-slate-900 dark:text-white">
                      {client.today.calories} / {client.dailyCalorieGoal} {tr.kcal}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        client.today.status === 'OVER'
                          ? 'bg-orange-500'
                          : client.today.status === 'NONE'
                            ? 'bg-slate-300'
                            : 'bg-emerald-500'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </main>
  );
}
