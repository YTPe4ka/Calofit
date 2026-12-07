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
  weightDelta: number;
  streakDays?: number;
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
  name: string;
  profile: {
    name: string;
    dateOfBirth: string;
    gender: 'MALE' | 'FEMALE';
    heightCm: number;
    weightKg: number;
    goal: 'LOSE_WEIGHT' | 'MAINTAIN' | 'GAIN_WEIGHT';
    dailyCalorieGoal: number;
  } | null;
  weightHistory: Array<{
    id: string;
    weightKg: number;
    note: string | null;
    recordedAt: string;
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

const MEAL_LABEL: Record<string, string> = {
  BREAKFAST: 'Завтрак',
  LUNCH: 'Обед',
  DINNER: 'Ужин',
  SNACK: 'Перекус',
};

const GOAL_LABEL: Record<string, string> = {
  LOSE_WEIGHT: 'Похудение',
  MAINTAIN: 'Поддержание',
  GAIN_WEIGHT: 'Набор веса',
};

function getTodayStr() {
  return new Date().toISOString().slice(0, 10);
}

export default function TrainerPage() {
  const { user, isLoading: authLoading } = useAuth();
  const params = useParams();
  const locale = (params?.locale as string) || 'ru';

  const [trainer, setTrainer] = useState<TrainerProfile | null>(null);
  const [clients, setClients] = useState<ClientSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [accessDenied, setAccessDenied] = useState(false);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'NONE' | 'ON_TRACK' | 'OVER'>('ALL');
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

  const loadTrainerData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [meRes, clientsRes] = await Promise.all([
        api.get<TrainerProfile>('/trainer/me'),
        api.get<ClientSummary[]>('/trainer/clients'),
      ]);
      setTrainer(meRes.data);
      setClients(clientsRes.data);
      setAccessDenied(false);
    } catch (err: any) {
      if (err?.response?.status === 403 || err?.response?.status === 401) {
        setAccessDenied(true);
      } else {
        toast.error('Не удалось загрузить данные тренера');
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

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
      toast.error('Ошибка загрузки данных участника');
    } finally {
      setIsLoadingDetail(false);
      setIsLoadingMeals(false);
    }
  }, []);

  const handleOpenClient = (clientId: string) => {
    const today = getTodayStr();
    setSelectedClientId(clientId);
    setSelectedDate(today);
    setIsEditingGoal(false);
    setNoteInput('');
    loadClientDetail(clientId, today);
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
      toast.error('Не удалось загрузить рацион за выбранную дату');
    } finally {
      setIsLoadingMeals(false);
    }
  };

  const handleCopyCode = () => {
    if (!trainer?.inviteCode) return;
    navigator.clipboard.writeText(trainer.inviteCode);
    toast.success(`Код ${trainer.inviteCode} скопирован!`);
  };

  const handleCopyInviteLink = () => {
    if (!trainer?.inviteCode || typeof window === 'undefined') return;
    const url = `${window.location.origin}/${locale}/dashboard?invite=${trainer.inviteCode}`;
    navigator.clipboard.writeText(url);
    toast.success('Ссылка-приглашение скопирована!');
  };

  const handleRegenerateCode = async () => {
    setIsRegenerating(true);
    try {
      const { data } = await api.post<{ inviteCode: string }>('/trainer/invite-code/regenerate');
      setTrainer((prev) => (prev ? { ...prev, inviteCode: data.inviteCode } : prev));
      toast.success(`Новый код: ${data.inviteCode}`);
    } catch {
      toast.error('Ошибка обновления кода');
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
      toast.success(`Напоминания отправлены: ${data.sentCount} из ${data.totalMissing}`);
    } catch {
      toast.error('Не удалось отправить напоминания');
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
        toast.success(`Напоминание отправлено для ${name}`);
      } else {
        toast.error('Не удалось отправить в Telegram');
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'У участницы не привязан Telegram');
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
      toast.success(
        data.notifiedTelegram
          ? 'Комментарий сохранён и отправлен в Telegram!'
          : 'Комментарий сохранён!',
      );
    } catch (err: any) {
      toast.error(
        err?.response?.data?.message ||
          err?.message ||
          'Не удалось отправить комментарий',
      );
    } finally {
      setIsSendingNote(false);
    }
  };

  const handleSaveGoal = async () => {
    if (!selectedClientId) return;
    const val = Number(goalInput);
    if (!val || val < 1000 || val > 6000) {
      toast.error('Укажите норму от 1000 до 6000 ккал');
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
      toast.success(`Норма обновлена: ${data.dailyCalorieGoal} ккал`);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Ошибка сохранения нормы');
    } finally {
      setIsSavingGoal(false);
    }
  };

  if (authLoading || isLoading) {
    return (
      <main className="min-h-screen flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 text-slate-500 dark:text-slate-400">
          <RefreshCw className="w-7 h-7 animate-spin text-indigo-500" />
          <p className="text-sm font-semibold">Загрузка панели тренера...</p>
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
            Доступ только для тренеров
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            У вашего аккаунта ({user?.email || 'не авторизован'}) нет роли <b>TRAINER</b>.
            Попросите администратора выдать вам права тренера в панели Admin.
          </p>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 text-white text-xs font-bold hover:bg-emerald-600 transition-all"
          >
            <ArrowLeft size={14} />
            На главную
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
            Все участники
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
                Напомнить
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
          <div className="p-12 text-center text-slate-400 text-sm">Загрузка карточки...</div>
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
                        🔥 {clientDetails.streakDays} дн. подряд
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {clientDetails.email} ·{' '}
                    {clientDetails.profile?.goal
                      ? GOAL_LABEL[clientDetails.profile.goal]
                      : 'Цель не задана'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="px-3.5 py-2 rounded-2xl bg-slate-100 dark:bg-slate-800/80 text-xs font-bold flex items-center gap-1.5">
                    <Ruler size={14} className="text-indigo-500" />
                    <span>{clientDetails.profile?.heightCm ?? '—'} см</span>
                  </div>
                  <div className="px-3.5 py-2 rounded-2xl bg-slate-100 dark:bg-slate-800/80 text-xs font-bold flex items-center gap-1.5">
                    <Scale size={14} className="text-emerald-500" />
                    <span>{clientDetails.profile?.weightKg ?? '—'} кг</span>
                  </div>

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
                        title="Сохранить норму"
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
                      title="Изменить дневную норму калорий"
                    >
                      <Flame size={14} />
                      <span>Норма: {clientDetails.profile?.dailyCalorieGoal ?? 2000} ккал</span>
                      <Edit3 size={12} className="opacity-70" />
                    </button>
                  )}
                </div>
              </div>

              {/* Weight History Chart + Strip */}
              <div className="pt-4 border-t border-gray-200/50 dark:border-slate-800 space-y-3">
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Scale size={14} className="text-emerald-500" />
                  Динамика и история веса ({clientDetails.weightHistory.length})
                </h2>

                <WeightChart data={clientDetails.weightHistory} />

                {clientDetails.weightHistory.length === 0 ? (
                  <p className="text-xs text-slate-400">История замеров веса пока пуста</p>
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
                            {new Date(w.recordedAt).toLocaleDateString('ru-RU', {
                              day: '2-digit',
                              month: 'short',
                            })}
                          </p>
                          <p className="text-sm font-black text-slate-900 dark:text-white mt-0.5">
                            {w.weightKg} кг
                          </p>
                          {diff !== 0 && (
                            <p
                              className={`text-[10px] font-bold flex items-center gap-0.5 mt-0.5 ${
                                diff < 0 ? 'text-emerald-500' : 'text-rose-500'
                              }`}
                            >
                              {diff < 0 ? <TrendingDown size={11} /> : <TrendingUp size={11} />}
                              {diff > 0 ? `+${diff}` : diff} кг
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* 7-Day Selector & Custom Date */}
            <div className="glass p-5 rounded-3xl dark:bg-slate-900/60 dark:border-slate-800 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Calendar size={16} className="text-indigo-500" />
                  Рацион за день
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
                  const dayLabel = dt.toLocaleDateString('ru-RU', { weekday: 'short' });
                  const numLabel = dt.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' });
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
                <div className="py-10 text-center text-xs text-slate-400">Загрузка приёмов пищи...</div>
              ) : clientMeals && (
                <div className="space-y-4 pt-2">
                  {/* Day Summary Banner */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/20">
                      <p className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 uppercase">Калории</p>
                      <p className="text-base font-black text-slate-900 dark:text-white">
                        {clientMeals.summary.totalCalories} / {clientMeals.dailyCalorieGoal}
                      </p>
                    </div>
                    <div className="p-3 rounded-2xl bg-blue-500/10 border border-blue-500/20">
                      <p className="text-[10px] font-bold text-blue-600 dark:text-blue-400 uppercase">Белки</p>
                      <p className="text-base font-black text-slate-900 dark:text-white">{clientMeals.summary.totalProtein} г</p>
                    </div>
                    <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20">
                      <p className="text-[10px] font-bold text-amber-600 dark:text-amber-400 uppercase">Жиры</p>
                      <p className="text-base font-black text-slate-900 dark:text-white">{clientMeals.summary.totalFat} г</p>
                    </div>
                    <div className="p-3 rounded-2xl bg-purple-500/10 border border-purple-500/20">
                      <p className="text-[10px] font-bold text-purple-600 dark:text-purple-400 uppercase">Углеводы</p>
                      <p className="text-base font-black text-slate-900 dark:text-white">{clientMeals.summary.totalCarbs} г</p>
                    </div>
                  </div>

                  {clientMeals.logs.length === 0 ? (
                    <div className="p-8 rounded-2xl bg-slate-50 dark:bg-slate-950/40 text-center text-xs text-slate-400">
                      За {selectedDate} приёмов пищи не найдено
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
                                  {MEAL_LABEL[log.mealType] || log.mealType}
                                </span>
                                <span className="text-[11px] font-semibold text-slate-400 flex items-center gap-1">
                                  <Clock size={11} />
                                  {new Date(log.loggedAt).toLocaleTimeString('ru-RU', {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })}
                                </span>
                              </div>
                              <span className="text-xs font-black text-rose-600 dark:text-rose-400">
                                🔥 {Math.round(log.calories)} ккал
                              </span>
                            </div>

                            <h3 className="text-sm font-black text-slate-900 dark:text-white">
                              {log.foodName}
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              Порция: {log.portionSize} · Б: {Math.round(log.protein)}г · Ж: {Math.round(log.fat)}г · У: {Math.round(log.carbs)}г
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
                      💬 Комментарий тренера за {selectedDate}
                    </h3>

                    <form onSubmit={handleSendNote} className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={noteInput}
                        onChange={(e) => setNoteInput(e.target.value)}
                        placeholder="Напишите похвалу или совет — участнице придёт пуш в Telegram..."
                        className="flex-1 px-4 py-2.5 rounded-xl border border-gray-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                      />
                      <button
                        type="submit"
                        disabled={isSendingNote || !noteInput.trim()}
                        className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-md transition-all active:scale-95 cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5"
                      >
                        <Send size={13} />
                        {isSendingNote ? 'Отправка...' : 'Отправить'}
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
                              {new Date(n.createdAt).toLocaleTimeString('ru-RU', {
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
      statusFilter === 'ALL' || c.today.status === statusFilter;

    return matchesSearch && matchesStatus;
  });

  const ateTodayCount = clients.filter((c) => c.today.mealsCount > 0).length;
  const notEatenCount = clients.filter((c) => c.today.mealsCount === 0).length;

  return (
    <main className="min-h-screen max-w-6xl mx-auto p-4 sm:p-6 pb-20 space-y-6">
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
              🏋️ Кабинет тренера
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Контроль питания, калорий и прогресса веса ваших участниц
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
                ? 'Отправка...'
                : `Напомнить не евшим (${notEatenCount})`}
            </button>
          )}
          <button
            onClick={loadTrainerData}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw size={14} />
            Обновить
          </button>
        </div>
      </div>

      {/* Invite Code & Quick Stats */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 glass p-5 rounded-3xl dark:bg-slate-900/60 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-500">
              Ваш инвайт-код для участниц
            </p>
            <div className="flex items-center gap-3">
              <span className="text-2xl font-black tracking-widest text-slate-900 dark:text-white font-mono">
                {trainer?.inviteCode}
              </span>
              <button
                onClick={handleCopyCode}
                className="p-2 rounded-xl bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 cursor-pointer transition-all"
                title="Скопировать код"
              >
                <Copy size={16} />
              </button>
              <button
                onClick={handleRegenerateCode}
                disabled={isRegenerating}
                className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer transition-all disabled:opacity-50"
                title="Сгенерировать новый код"
              >
                <RefreshCw size={15} className={isRegenerating ? 'animate-spin' : ''} />
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Участница вводит этот код в своём Профиле (или переходит по ссылке) и появляется у вас.
            </p>
          </div>

          <button
            onClick={handleCopyInviteLink}
            className="shrink-0 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-md transition-all active:scale-95 cursor-pointer flex items-center justify-center gap-2"
          >
            <Copy size={14} />
            Скопировать ссылку
          </button>
        </div>

        <div className="glass p-5 rounded-3xl dark:bg-slate-900/60 dark:border-slate-800 grid grid-cols-3 gap-2 text-center items-center">
          <div>
            <p className="text-[10px] font-bold text-slate-400 uppercase">Всего</p>
            <p className="text-2xl font-black text-slate-900 dark:text-white mt-0.5">{clients.length}</p>
          </div>
          <div>
            <p className="text-[10px] font-bold text-emerald-500 uppercase">Ели</p>
            <p className="text-2xl font-black text-emerald-500 mt-0.5">{ateTodayCount}</p>
          </div>
          <div>
            <p className="text-[10px] font-bold text-rose-500 uppercase">Не ели</p>
            <p className="text-2xl font-black text-rose-500 mt-0.5">{notEatenCount}</p>
          </div>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          {([
            { id: 'ALL', label: `Все (${clients.length})` },
            { id: 'NONE', label: `🔴 Не ели сегодня (${notEatenCount})` },
            { id: 'ON_TRACK', label: '🟢 В норме' },
            { id: 'OVER', label: '🟠 Перебор' },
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
            placeholder="Поиск по имени, @username..."
            className="w-full pl-9 pr-4 py-2 rounded-xl border border-gray-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
          />
        </div>
      </div>

      {/* Clients Grid */}
      {filteredClients.length === 0 ? (
        <div className="glass p-12 rounded-3xl dark:bg-slate-900/60 dark:border-slate-800 text-center space-y-2">
          <Users size={32} className="mx-auto text-slate-300 dark:text-slate-600" />
          <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
            {clients.length === 0
              ? 'Пока нет подключённых участниц'
              : 'Никого не найдено по фильтру'}
          </p>
          {clients.length === 0 && (
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              Отправьте ваш инвайт-код <b>{trainer?.inviteCode}</b> или ссылку-приглашение участницам,
              чтобы они подключились к вашему кабинету.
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
                          🔥 {client.streakDays} дн.
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400">
                      {client.telegramUsername ? `@${client.telegramUsername}` : client.email}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {client.today.status === 'NONE' && client.hasTelegram && (
                      <button
                        type="button"
                        onClick={(e) => handleRemindSingle(e, client.id, client.name)}
                        className="p-1.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/20 cursor-pointer"
                        title="Напомнить в Telegram"
                      >
                        <Bell size={13} />
                      </button>
                    )}

                    {client.today.status === 'NONE' && (
                      <span className="px-2.5 py-1 rounded-xl text-[10px] font-extrabold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
                        🔴 Не ела сегодня
                      </span>
                    )}
                    {client.today.status === 'LOW' && (
                      <span className="px-2.5 py-1 rounded-xl text-[10px] font-extrabold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                        🟡 Мало записей
                      </span>
                    )}
                    {client.today.status === 'ON_TRACK' && (
                      <span className="px-2.5 py-1 rounded-xl text-[10px] font-extrabold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center gap-1">
                        <CheckCircle2 size={11} /> В норме
                      </span>
                    )}
                    {client.today.status === 'OVER' && (
                      <span className="px-2.5 py-1 rounded-xl text-[10px] font-extrabold bg-orange-500/10 text-orange-600 dark:text-orange-400 border border-orange-500/20">
                        🟠 Перебор
                      </span>
                    )}
                  </div>
                </div>

                {/* Weight & Height */}
                <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300 flex-wrap">
                  <span className="font-semibold">
                    Вес: <b>{client.currentWeightKg ?? '—'} кг</b>
                  </span>
                  {client.weightDelta !== 0 && (
                    <span
                      className={`font-bold px-2 py-0.5 rounded-lg text-[11px] ${
                        client.weightDelta < 0
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                          : 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {client.weightDelta > 0 ? `+${client.weightDelta}` : client.weightDelta} кг от старта
                    </span>
                  )}
                  <span className="text-slate-400">
                    Рост: {client.heightCm ?? '—'} см
                  </span>
                </div>

                {/* Today Progress Bar */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <Utensils size={12} className="text-emerald-500" />
                      Приёмов пищи: {client.today.mealsCount}
                    </span>
                    <span className="font-black text-slate-900 dark:text-white">
                      {client.today.calories} / {client.dailyCalorieGoal} ккал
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
