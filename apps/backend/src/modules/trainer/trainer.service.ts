import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { format, subDays } from 'date-fns';
import { PrismaService } from '../../prisma/prisma.service';
import { ChatService } from '../chat/chat.service';
import { StorageService } from '../storage/storage.service';
import { TelegramService } from '../telegram/telegram.service';

const JUNK_KEYWORDS = [
  'морожен', 'торт', 'пирожн', 'шоколад', 'бургер', 'пицц', 'фри', 'кола',
  'шаурм', 'пончик', 'чипс', 'сладк', 'конфет', 'газиров', 'фастфуд',
  'ice cream', 'cake', 'chocolate', 'burger', 'pizza', 'fries', 'donut',
  'muzqaymoq', 'tort', 'shokolad', 'gamburger', 'pitsa', 'shaurma', 'kola',
];

@Injectable()
export class TrainerService {
  private readonly logger = new Logger(TrainerService.name);

  constructor(
    private prisma: PrismaService,
    private telegramService: TelegramService,
    private storageService: StorageService,
    private chatService: ChatService,
  ) {}

  private analyzeBehavior(
    mealLogs: Array<{ foodName?: string; calories: any; loggedAt: Date }>,
    dailyGoal: number,
    streakDays: number,
  ) {
    let lateNightCount = 0;
    let junkCount = 0;
    const dailyCalories = new Map<string, number>();

    for (const m of mealLogs) {
      const localHour = (m.loggedAt.getUTCHours() + 5) % 24;
      if (localHour >= 23 || localHour < 5) {
        lateNightCount++;
      }
      const foodLower = (m.foodName || '').toLowerCase();
      if (JUNK_KEYWORDS.some((kw) => foodLower.includes(kw))) {
        junkCount++;
      }
      const dayKey = format(m.loggedAt, 'yyyy-MM-dd');
      dailyCalories.set(
        dayKey,
        (dailyCalories.get(dayKey) || 0) + Number(m.calories),
      );
    }

    let overDays = 0;
    for (const cal of dailyCalories.values()) {
      if (cal > dailyGoal * 1.1) overDays++;
    }

    const alerts: Array<'LATE_NIGHT' | 'JUNK_STREAK' | 'OVER_STREAK'> = [];
    if (lateNightCount >= 1) alerts.push('LATE_NIGHT');
    if (junkCount >= 3) alerts.push('JUNK_STREAK');
    if (overDays >= 3) alerts.push('OVER_STREAK');

    const todayStr = format(new Date(), 'yyyy-MM-dd');
    const todayCal = dailyCalories.get(todayStr) || 0;
    const todayOnTrack =
      todayCal >= dailyGoal * 0.6 && todayCal <= dailyGoal * 1.1;

    const isStar =
      alerts.length === 0 && (streakDays >= 3 || todayOnTrack);

    const rating: 'STAR' | 'NEEDS_MOTIVATION' | 'NORMAL' =
      alerts.length > 0 ? 'NEEDS_MOTIVATION' : isStar ? 'STAR' : 'NORMAL';

    return {
      alerts,
      rating,
      lateNightCount,
      junkCount,
      overDays,
    };
  }

  private generateCode(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    return `FIT-${code}`;
  }

  private computeStreakDays(loggedDates: Date[]): number {
    if (loggedDates.length === 0) return 0;
    const dateSet = new Set(loggedDates.map((d) => format(d, 'yyyy-MM-dd')));
    const todayStr = format(new Date(), 'yyyy-MM-dd');
    const yesterdayStr = format(subDays(new Date(), 1), 'yyyy-MM-dd');

    let cursor = dateSet.has(todayStr)
      ? new Date()
      : dateSet.has(yesterdayStr)
        ? subDays(new Date(), 1)
        : null;

    if (!cursor) return 0;

    let streak = 0;
    for (let i = 0; i < 365; i++) {
      const key = format(subDays(cursor, i), 'yyyy-MM-dd');
      if (dateSet.has(key)) {
        streak++;
      } else {
        break;
      }
    }
    return streak;
  }

  private async ensureTrainerAccess(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        role: true,
        inviteCode: true,
        telegramUsername: true,
        telegramChatId: true,
        profile: { select: { name: true } },
      },
    });

    if (!user || (user.role !== 'TRAINER' && user.role !== 'ADMIN')) {
      throw new ForbiddenException({
        error: 'TRAINER_ACCESS_DENIED',
        message: 'Доступ разрешен только тренерам',
      });
    }

    if (!user.inviteCode) {
      const inviteCode = this.generateCode();
      await this.prisma.user.update({
        where: { id: user.id },
        data: { inviteCode },
      });
      user.inviteCode = inviteCode;
    }

    return user;
  }

  async getTrainerProfile(userId: string, targetTrainerId?: string) {
    const actor = await this.ensureTrainerAccess(userId);
    let target = actor;

    if (targetTrainerId && actor.role === 'ADMIN' && targetTrainerId !== actor.id) {
      const found = await this.prisma.user.findUnique({
        where: { id: targetTrainerId },
        select: {
          id: true,
          email: true,
          role: true,
          inviteCode: true,
          telegramUsername: true,
          telegramChatId: true,
          profile: { select: { name: true } },
        },
      });
      if (!found) {
        throw new NotFoundException({
          error: 'TRAINER_NOT_FOUND',
          message: 'Тренер не найден',
        });
      }
      target = found;
    }

    const clientCount = await this.prisma.user.count({
      where: { trainerId: target.id },
    });

    return {
      id: target.id,
      email: target.email,
      name:
        target.profile?.name || target.telegramUsername || target.email,
      role: target.role,
      inviteCode: target.inviteCode,
      clientCount,
      isAdminImpersonation: target.id !== actor.id,
    };
  }

  async regenerateInviteCode(userId: string) {
    await this.ensureTrainerAccess(userId);
    const inviteCode = this.generateCode();
    await this.prisma.user.update({
      where: { id: userId },
      data: { inviteCode },
    });
    return { inviteCode };
  }

  async joinTrainer(userId: string, rawCode: string) {
    const code = (rawCode || '').trim().toUpperCase();
    if (!code) {
      throw new BadRequestException({
        error: 'INVALID_CODE',
        message: 'Введите инвайт-код тренера',
      });
    }

    const trainer = await this.prisma.user.findFirst({
      where: {
        inviteCode: code,
        role: { in: ['TRAINER', 'ADMIN'] },
      },
      select: {
        id: true,
        email: true,
        telegramUsername: true,
        profile: { select: { name: true } },
      },
    });

    if (!trainer) {
      throw new NotFoundException({
        error: 'TRAINER_NOT_FOUND',
        message: 'Тренер с таким инвайт-кодом не найден',
      });
    }

    if (trainer.id === userId) {
      throw new BadRequestException({
        error: 'SELF_JOIN',
        message: 'Нельзя привязаться к самому себе',
      });
    }

    await this.prisma.user.update({
      where: { id: userId },
      data: { trainerId: trainer.id },
    });

    return {
      trainer: {
        id: trainer.id,
        name:
          trainer.profile?.name || trainer.telegramUsername || trainer.email,
      },
    };
  }

  async leaveTrainer(userId: string) {
    await this.prisma.user.update({
      where: { id: userId },
      data: { trainerId: null },
    });
    return { success: true };
  }

  async getMyClientSummary(userId: string) {
    const todayStr = format(new Date(), 'yyyy-MM-dd');
    const thirtyDaysAgo = subDays(new Date(), 30);

    const [profile, recentMeals, notes] = await Promise.all([
      this.prisma.profile.findUnique({
        where: { userId },
        select: { dailyCalorieGoal: true },
      }),
      this.prisma.mealLog.findMany({
        where: { userId, loggedAt: { gte: thirtyDaysAgo } },
        select: { foodName: true, calories: true, loggedAt: true },
        orderBy: { loggedAt: 'desc' },
      }),
      this.prisma.trainerNote.findMany({
        where: { clientId: userId },
        orderBy: { createdAt: 'desc' },
        take: 10,
        include: {
          trainer: {
            select: {
              email: true,
              telegramUsername: true,
              profile: { select: { name: true } },
            },
          },
        },
      }),
    ]);

    const streakDays = this.computeStreakDays(recentMeals.map((m) => m.loggedAt));
    const behavior = this.analyzeBehavior(
      recentMeals,
      profile?.dailyCalorieGoal ?? 2000,
      streakDays,
    );

    return {
      date: todayStr,
      streakDays,
      behavior,
      notes: notes.map((n) => ({
        id: n.id,
        date: n.date,
        message: n.message,
        createdAt: n.createdAt,
        trainerName:
          n.trainer.profile?.name ||
          n.trainer.telegramUsername ||
          n.trainer.email,
      })),
    };
  }

  async getClients(trainerUserId: string, query?: string, targetTrainerId?: string) {
    const trainer = await this.ensureTrainerAccess(trainerUserId);
    const effectiveTrainerId =
      targetTrainerId && trainer.role === 'ADMIN' ? targetTrainerId : trainer.id;

    const where: any = {
      trainerId: effectiveTrainerId,
    };

    if (query && query.trim()) {
      const q = query.trim();
      where.OR = [
        { email: { contains: q, mode: 'insensitive' } },
        { telegramUsername: { contains: q, mode: 'insensitive' } },
        { profile: { name: { contains: q, mode: 'insensitive' } } },
      ];
    }

    const dateStr = format(new Date(), 'yyyy-MM-dd');
    const startOfDay = new Date(`${dateStr}T00:00:00.000Z`);
    const endOfDay = new Date(`${dateStr}T23:59:59.999Z`);
    const thirtyDaysAgo = subDays(new Date(), 30);

    const clients = await this.prisma.user.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        email: true,
        telegramUsername: true,
        telegramChatId: true,
        createdAt: true,
        profile: {
          select: {
            name: true,
            gender: true,
            heightCm: true,
            weightKg: true,
            targetWeightKg: true,
            goal: true,
            dailyCalorieGoal: true,
          },
        },
        weightLogs: {
          orderBy: { recordedAt: 'asc' },
          select: { weightKg: true, recordedAt: true },
        },
        mealLogs: {
          where: { loggedAt: { gte: thirtyDaysAgo } },
          orderBy: { loggedAt: 'desc' },
          select: {
            foodName: true,
            calories: true,
            protein: true,
            fat: true,
            carbs: true,
            loggedAt: true,
          },
        },
      },
    });

    return clients.map((client) => {
      const todayMeals = client.mealLogs.filter(
        (m) => m.loggedAt >= startOfDay && m.loggedAt <= endOfDay,
      );

      const todayTotals = todayMeals.reduce(
        (acc, m) => ({
          calories: acc.calories + Number(m.calories),
          protein: acc.protein + Number(m.protein),
          fat: acc.fat + Number(m.fat),
          carbs: acc.carbs + Number(m.carbs),
        }),
        { calories: 0, protein: 0, fat: 0, carbs: 0 },
      );

      const dailyGoal = client.profile?.dailyCalorieGoal ?? 2000;
      const mealsCount = todayMeals.length;
      const lastMealAt = todayMeals[0]?.loggedAt ?? null;

      let status: 'NONE' | 'LOW' | 'ON_TRACK' | 'OVER' = 'NONE';
      if (mealsCount === 0) {
        status = 'NONE';
      } else if (todayTotals.calories > dailyGoal * 1.1) {
        status = 'OVER';
      } else if (todayTotals.calories < dailyGoal * 0.4) {
        status = 'LOW';
      } else {
        status = 'ON_TRACK';
      }

      const currentWeightKg = client.profile?.weightKg
        ? Number(client.profile.weightKg)
        : client.weightLogs.length > 0
          ? Number(client.weightLogs[client.weightLogs.length - 1].weightKg)
          : null;

      const startWeightKg =
        client.weightLogs.length > 0
          ? Number(client.weightLogs[0].weightKg)
          : currentWeightKg;

      const weightDelta =
        currentWeightKg !== null && startWeightKg !== null
          ? Math.round((currentWeightKg - startWeightKg) * 10) / 10
          : 0;

      const streakDays = this.computeStreakDays(
        client.mealLogs.map((m) => m.loggedAt),
      );

      const behavior = this.analyzeBehavior(
        client.mealLogs,
        dailyGoal,
        streakDays,
      );

      return {
        id: client.id,
        email: client.email,
        telegramUsername: client.telegramUsername,
        hasTelegram: !!client.telegramChatId,
        name:
          client.profile?.name ||
          client.telegramUsername ||
          client.email.split('@')[0],
        gender: client.profile?.gender ?? null,
        heightCm: client.profile?.heightCm ?? null,
        currentWeightKg,
        startWeightKg,
        targetWeightKg: client.profile?.targetWeightKg
          ? Number(client.profile.targetWeightKg)
          : null,
        weightDelta,
        streakDays,
        behavior,
        goal: client.profile?.goal ?? null,
        dailyCalorieGoal: dailyGoal,
        today: {
          date: dateStr,
          calories: Math.round(todayTotals.calories),
          protein: Math.round(todayTotals.protein),
          fat: Math.round(todayTotals.fat),
          carbs: Math.round(todayTotals.carbs),
          mealsCount,
          lastMealAt,
          status,
        },
      };
    });
  }

  private async verifyClientOwnership(trainerUserId: string, clientId: string) {
    const trainer = await this.ensureTrainerAccess(trainerUserId);

    const client = await this.prisma.user.findUnique({
      where: { id: clientId },
      select: {
        id: true,
        trainerId: true,
        email: true,
        telegramUsername: true,
        telegramChatId: true,
        createdAt: true,
        profile: true,
      },
    });

    if (!client) {
      throw new NotFoundException({
        error: 'CLIENT_NOT_FOUND',
        message: 'Участник не найден',
      });
    }

    if (client.trainerId !== trainer.id && trainer.role !== 'ADMIN') {
      throw new ForbiddenException({
        error: 'FORBIDDEN',
        message: 'Этот участник не привязан к вашему аккаунту тренера',
      });
    }

    return { client, trainer };
  }

  async getClientDetails(trainerUserId: string, clientId: string) {
    const { client } = await this.verifyClientOwnership(
      trainerUserId,
      clientId,
    );

    const thirtyDaysAgo = subDays(new Date(), 30);
    const sevenDaysAgo = subDays(new Date(), 6);
    const startOfPeriod = new Date(
      `${format(sevenDaysAgo, 'yyyy-MM-dd')}T00:00:00.000Z`,
    );

    const [weightLogs, recentMeals, progressPhotos] = await Promise.all([
      this.prisma.weightLog.findMany({
        where: { userId: client.id },
        orderBy: { recordedAt: 'desc' },
        take: 100,
      }),
      this.prisma.mealLog.findMany({
        where: {
          userId: client.id,
          loggedAt: { gte: thirtyDaysAgo },
        },
        select: {
          foodName: true,
          calories: true,
          loggedAt: true,
        },
      }),
      this.prisma.progressPhoto.findMany({
        where: { userId: client.id },
        orderBy: { takenAt: 'desc' },
        take: 20,
      }),
    ]);

    const dailyMap = new Map<string, { calories: number; mealsCount: number }>();
    for (let i = 0; i < 7; i++) {
      const d = format(subDays(new Date(), i), 'yyyy-MM-dd');
      dailyMap.set(d, { calories: 0, mealsCount: 0 });
    }
    for (const m of recentMeals) {
      if (m.loggedAt >= startOfPeriod) {
        const d = format(m.loggedAt, 'yyyy-MM-dd');
        const existing = dailyMap.get(d);
        if (existing) {
          existing.calories += Number(m.calories);
          existing.mealsCount += 1;
        }
      }
    }

    const weeklySummary = Array.from(dailyMap.entries()).map(([date, val]) => ({
      date,
      calories: Math.round(val.calories),
      mealsCount: val.mealsCount,
    }));

    const streakDays = this.computeStreakDays(
      recentMeals.map((m) => m.loggedAt),
    );
    const behavior = this.analyzeBehavior(
      recentMeals,
      client.profile?.dailyCalorieGoal ?? 2000,
      streakDays,
    );

    const signedPhotos = await Promise.all(
      progressPhotos.map(async (p) => {
        let imageUrl = '';
        try {
          imageUrl = await this.storageService.getSignedUrl(p.storageKey);
        } catch {}
        return {
          id: p.id,
          imageUrl,
          weightKg: p.weightKg ? Number(p.weightKg) : null,
          note: p.note,
          takenAt: p.takenAt,
        };
      }),
    );

    return {
      id: client.id,
      email: client.email,
      telegramUsername: client.telegramUsername,
      hasTelegram: !!client.telegramChatId,
      streakDays,
      behavior,
      name:
        client.profile?.name ||
        client.telegramUsername ||
        client.email.split('@')[0],
      profile: client.profile
        ? {
            ...client.profile,
            weightKg: Number(client.profile.weightKg),
            targetWeightKg: client.profile.targetWeightKg
              ? Number(client.profile.targetWeightKg)
              : null,
          }
        : null,
      weightHistory: weightLogs.map((w) => ({
        id: w.id,
        weightKg: Number(w.weightKg),
        note: w.note,
        recordedAt: w.recordedAt,
      })),
      progressPhotos: signedPhotos,
      weeklySummary,
    };
  }

  async getClientMeals(
    trainerUserId: string,
    clientId: string,
    date?: string,
  ) {
    const { client } = await this.verifyClientOwnership(
      trainerUserId,
      clientId,
    );

    const targetDate = date ? new Date(date) : new Date();
    const dateStr = format(targetDate, 'yyyy-MM-dd');
    const startOfDay = new Date(`${dateStr}T00:00:00.000Z`);
    const endOfDay = new Date(`${dateStr}T23:59:59.999Z`);

    const [logs, notes] = await Promise.all([
      this.prisma.mealLog.findMany({
        where: {
          userId: client.id,
          loggedAt: { gte: startOfDay, lte: endOfDay },
        },
        orderBy: { loggedAt: 'asc' },
      }),
      this.prisma.trainerNote.findMany({
        where: {
          clientId: client.id,
          date: dateStr,
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const summary = logs.reduce(
      (acc, log) => ({
        totalCalories: acc.totalCalories + Number(log.calories),
        totalProtein: acc.totalProtein + Number(log.protein),
        totalFat: acc.totalFat + Number(log.fat),
        totalCarbs: acc.totalCarbs + Number(log.carbs),
        logCount: acc.logCount + 1,
      }),
      {
        totalCalories: 0,
        totalProtein: 0,
        totalFat: 0,
        totalCarbs: 0,
        logCount: 0,
      },
    );

    return {
      date: dateStr,
      dailyCalorieGoal: client.profile?.dailyCalorieGoal ?? 2000,
      summary: {
        totalCalories: Math.round(summary.totalCalories),
        totalProtein: Math.round(summary.totalProtein),
        totalFat: Math.round(summary.totalFat),
        totalCarbs: Math.round(summary.totalCarbs),
        logCount: summary.logCount,
      },
      logs: logs.map((l) => ({
        ...l,
        calories: Number(l.calories),
        protein: Number(l.protein),
        fat: Number(l.fat),
        carbs: Number(l.carbs),
      })),
      notes,
    };
  }

  async addClientNote(
    trainerUserId: string,
    clientId: string,
    body: { date?: string; mealLogId?: string; message: string },
  ) {
    const message = (body?.message || '').trim();
    if (!message) {
      throw new BadRequestException({
        error: 'EMPTY_MESSAGE',
        message: 'Введите текст комментария',
      });
    }

    const { client, trainer } = await this.verifyClientOwnership(
      trainerUserId,
      clientId,
    );
    const dateStr = body?.date || format(new Date(), 'yyyy-MM-dd');

    const note = await this.prisma.trainerNote.create({
      data: {
        trainerId: trainer.id,
        clientId: client.id,
        date: dateStr,
        mealLogId: body?.mealLogId || null,
        message,
      },
    });

    let notifiedTelegram = false;
    if (client.telegramChatId) {
      const trainerName =
        trainer.profile?.name || trainer.telegramUsername || 'Ваш тренер';
      const tgText =
        `🔔 <b>У тебя новое уведомление от тренера (${trainerName})</b> за <b>${dateStr}</b>!\n\n` +
        `💬 «${message}»\n\n` +
        `Нажми кнопку ниже, чтобы посмотреть подробнее в CaloFit 👇`;
      notifiedTelegram = await this.telegramService.sendDirectNotification(
        client.telegramChatId,
        tgText,
      );
    }

    return { note, notifiedTelegram };
  }

  async updateClientCalorieGoal(
    trainerUserId: string,
    clientId: string,
    dailyCalorieGoal: number,
  ) {
    const goalNum = Math.round(Number(dailyCalorieGoal));
    if (!goalNum || goalNum < 1000 || goalNum > 6000) {
      throw new BadRequestException({
        error: 'INVALID_GOAL',
        message: 'Норма калорий должна быть от 1000 до 6000 ккал',
      });
    }

    const { client } = await this.verifyClientOwnership(
      trainerUserId,
      clientId,
    );

    if (!client.profile) {
      throw new NotFoundException({
        error: 'PROFILE_NOT_FOUND',
        message: 'Участница ещё не заполнила профиль',
      });
    }

    const updated = await this.prisma.profile.update({
      where: { userId: client.id },
      data: { dailyCalorieGoal: goalNum },
    });

    if (client.telegramChatId) {
      await this.telegramService.sendDirectNotification(
        client.telegramChatId,
        `🎯 <b>Тренер обновил вашу дневную норму калорий:</b> ${goalNum} ккал/день.`,
      );
    }

    return { dailyCalorieGoal: updated.dailyCalorieGoal };
  }

  async remindClient(trainerUserId: string, clientId: string) {
    const { client, trainer } = await this.verifyClientOwnership(
      trainerUserId,
      clientId,
    );

    if (!client.telegramChatId) {
      throw new BadRequestException({
        error: 'NO_TELEGRAM',
        message: 'У этой участницы не привязан Telegram-бот',
      });
    }

    const trainerName =
      trainer.profile?.name || trainer.telegramUsername || 'Тренер';
    const sent = await this.telegramService.sendDirectNotification(
      client.telegramChatId,
      `👋 Привет! <b>${trainerName}</b> ждёт твой отчёт по питанию за сегодня.\nСфотографируй тарелку или запиши приём пищи в CaloFit 💚`,
    );

    return { sent };
  }

  async praiseClient(trainerUserId: string, clientId: string) {
    const { client, trainer } = await this.verifyClientOwnership(
      trainerUserId,
      clientId,
    );

    if (!client.telegramChatId) {
      throw new BadRequestException({
        error: 'NO_TELEGRAM',
        message: 'У этой участницы не привязан Telegram-бот',
      });
    }

    const trainerName =
      trainer.profile?.name || trainer.telegramUsername || 'Тренер';
    const sent = await this.telegramService.sendDirectNotification(
      client.telegramChatId,
      `🌟 <b>Браво!</b> Тренер <b>${trainerName}</b> хвалит тебя за отличное питание и дисциплину! Так держать — ты супер! 💚🔥`,
    );

    return { sent };
  }

  // ─── Retention & Praise Cron (19:00 GMT+5) ──────────────
  @Cron('0 14 * * *')
  async sendRetentionAndPraiseMessages() {
    try {
      const twoDaysAgo = subDays(new Date(), 2);
      const users = await this.prisma.user.findMany({
        where: {
          role: 'USER',
          telegramChatId: { not: null },
        },
        select: {
          id: true,
          telegramChatId: true,
          profile: { select: { name: true } },
          mealLogs: {
            orderBy: { loggedAt: 'desc' },
            take: 1,
            select: { loggedAt: true },
          },
        },
      });

      for (const u of users) {
        if (!u.telegramChatId) continue;
        const lastMeal = u.mealLogs[0]?.loggedAt;
        if (!lastMeal || lastMeal < twoDaysAgo) {
          const name = u.profile?.name || 'привет';
          await this.telegramService.sendDirectNotification(
            u.telegramChatId,
            `👋 ${name}, мы скучаем в CaloFit!\nНе забрасывай свой дневник — просто сфотографируй тарелку, и ИИ всё посчитает за 3 секунды 💚`,
          );
        }
      }
    } catch (err) {
      this.logger.error('Failed to send retention messages', err);
    }
  }

  async remindMissingClients(trainerUserId: string) {
    const trainer = await this.ensureTrainerAccess(trainerUserId);
    const dateStr = format(new Date(), 'yyyy-MM-dd');
    const startOfDay = new Date(`${dateStr}T00:00:00.000Z`);
    const endOfDay = new Date(`${dateStr}T23:59:59.999Z`);

    const clients = await this.prisma.user.findMany({
      where: { trainerId: trainer.id },
      select: {
        id: true,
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

    let sentCount = 0;
    for (const c of missing) {
      if (c.telegramChatId) {
        const ok = await this.telegramService.sendDirectNotification(
          c.telegramChatId,
          `👋 Привет! <b>${trainerName}</b> напоминает: не забудь записать сегодняшний рацион в CaloFit 💚`,
        );
        if (ok) sentCount++;
      }
    }

    return {
      totalMissing: missing.length,
      sentCount,
    };
  }

  // ─── Daily 21:00 (GMT+5) Summary to Trainers ────────────
  @Cron('0 16 * * *')
  async sendDailyTrainerSummaries() {
    try {
      const trainers = await this.prisma.user.findMany({
        where: {
          role: { in: ['TRAINER', 'ADMIN'] },
          telegramChatId: { not: null },
        },
        select: {
          id: true,
          telegramChatId: true,
          profile: { select: { name: true } },
        },
      });

      const dateStr = format(new Date(), 'yyyy-MM-dd');
      const startOfDay = new Date(`${dateStr}T00:00:00.000Z`);
      const endOfDay = new Date(`${dateStr}T23:59:59.999Z`);

      for (const trainer of trainers) {
        if (!trainer.telegramChatId) continue;

        const clients = await this.prisma.user.findMany({
          where: { trainerId: trainer.id },
          select: {
            email: true,
            telegramUsername: true,
            profile: { select: { name: true } },
            mealLogs: {
              where: { loggedAt: { gte: startOfDay, lte: endOfDay } },
              select: { id: true },
            },
          },
        });

        if (clients.length === 0) continue;

        const reported = clients.filter((c) => c.mealLogs.length > 0);
        const missed = clients.filter((c) => c.mealLogs.length === 0);

        const missedNames = missed
          .slice(0, 10)
          .map(
            (c) =>
              c.profile?.name ||
              (c.telegramUsername ? `@${c.telegramUsername}` : c.email.split('@')[0]),
          )
          .join(', ');

        let text =
          `📊 <b>Итоги дня от CaloFit</b> (${dateStr}):\n\n` +
          `✅ Отчитались: <b>${reported.length} из ${clients.length}</b> участниц.\n`;

        if (missed.length > 0) {
          text += `🔴 Пропустили сегодня: ${missedNames}${missed.length > 10 ? ` и ещё ${missed.length - 10}` : ''}`;
        } else {
          text += `🎉 Все участницы сегодня записали питание!`;
        }

        await this.telegramService.sendDirectNotification(
          trainer.telegramChatId,
          text,
        );
      }
    } catch (err) {
      this.logger.error('Failed to send daily trainer summaries', err);
    }
  }

  // ─── Personal Weekly AI Review (On-demand & Sunday Cron) ─
  async buildWeeklyAiSummaryForUser(userId: string, locale = 'uz') {
    const sevenDaysAgo = subDays(new Date(), 7);
    const [profile, meals, weights] = await Promise.all([
      this.prisma.profile.findUnique({ where: { userId } }),
      this.prisma.mealLog.findMany({
        where: { userId, loggedAt: { gte: sevenDaysAgo } },
        select: { foodName: true, calories: true, protein: true, fat: true, carbs: true, loggedAt: true },
        orderBy: { loggedAt: 'desc' },
      }),
      this.prisma.weightLog.findMany({
        where: { userId },
        orderBy: { recordedAt: 'desc' },
        take: 5,
      }),
    ]);

    const daysCount = new Set(meals.map((m) => format(m.loggedAt, 'yyyy-MM-dd'))).size || 1;
    const totalCal = meals.reduce((s, m) => s + Number(m.calories), 0);
    const totalP = meals.reduce((s, m) => s + Number(m.protein), 0);
    const avgCal = Math.round(totalCal / daysCount);
    const avgP = Math.round(totalP / daysCount);
    const goalCal = profile?.dailyCalorieGoal ?? 2000;
    const currentW = profile?.weightKg ? Number(profile.weightKg) : null;
    const targetW = profile?.targetWeightKg ? Number(profile.targetWeightKg) : null;
    const prevW = weights.length >= 2 ? Number(weights[1].weightKg) : currentW;
    const weekDelta =
      currentW !== null && prevW !== null ? Math.round((currentW - prevW) * 10) / 10 : 0;

    const topFoods = meals.slice(0, 8).map((m) => m.foodName).join(', ') || 'нет записей';
    const langName = locale === 'ru' ? 'русском' : locale === 'en' ? 'English' : 'узбекском (латиница)';

    const prompt = `Сделай краткий (3-4 предложения), тёплый персональный итог недели по питанию на ${langName} языке.
Данные участницы:
- Средний калораж: ${avgCal} ккал/день (цель: ${goalCal} ккал)
- Средний белок: ${avgP} г/день
- Приёмов пищи за неделю: ${meals.length} (активных дней: ${daysCount})
- Текущий вес: ${currentW ?? '—'} кг, изменение: ${weekDelta} кг, цель веса: ${targetW ?? 'не указана'} кг
- Примеры блюд: ${topFoods}
Дай 1 похвалу и 2 конкретных совета на следующую неделю.`;

    const review = await this.chatService.getResponse({ message: prompt });
    return {
      avgCalories: avgCal,
      avgProtein: avgP,
      mealsCount: meals.length,
      activeDays: daysCount,
      weekWeightDelta: weekDelta,
      review,
    };
  }

  async generateClientWeeklyAiReview(
    trainerUserId: string,
    clientId: string,
    locale = 'uz',
    sendToTelegram = false,
  ) {
    const { client } = await this.verifyClientOwnership(trainerUserId, clientId);
    const result = await this.buildWeeklyAiSummaryForUser(client.id, locale);

    let notifiedTelegram = false;
    if (sendToTelegram && client.telegramChatId) {
      notifiedTelegram = await this.telegramService.sendDirectNotification(
        client.telegramChatId,
        `🧠 <b>Персональный AI-итог недели:</b>\n\n${result.review}`,
      );
    }

    return { ...result, notifiedTelegram };
  }

  // Every Sunday at 20:00 (GMT+5)
  @Cron('0 15 * * 0')
  async sendWeeklyAiReviews() {
    try {
      const users = await this.prisma.user.findMany({
        where: { role: 'USER', telegramChatId: { not: null } },
        select: { id: true, telegramChatId: true },
      });

      for (const u of users) {
        if (!u.telegramChatId) continue;
        try {
          const res = await this.buildWeeklyAiSummaryForUser(u.id, 'uz');
          if (res.mealsCount === 0) continue;
          await this.telegramService.sendDirectNotification(
            u.telegramChatId,
            `🧠 <b>Haftalik AI-hisobotingiz:</b>\n\n${res.review}`,
          );
        } catch {}
      }
    } catch (err) {
      this.logger.error('Failed to send weekly AI reviews', err);
    }
  }
}
