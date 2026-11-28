import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { format, subDays } from 'date-fns';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class TrainerService {
  constructor(private prisma: PrismaService) {}

  private generateCode(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    return `FIT-${code}`;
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

  async getTrainerProfile(userId: string) {
    const trainer = await this.ensureTrainerAccess(userId);
    const clientCount = await this.prisma.user.count({
      where: { trainerId: trainer.id },
    });

    return {
      id: trainer.id,
      email: trainer.email,
      name:
        trainer.profile?.name || trainer.telegramUsername || trainer.email,
      role: trainer.role,
      inviteCode: trainer.inviteCode,
      clientCount,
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

  async getClients(trainerUserId: string, query?: string) {
    const trainer = await this.ensureTrainerAccess(trainerUserId);

    const where: any = {
      trainerId: trainer.id,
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

    const clients = await this.prisma.user.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        email: true,
        telegramUsername: true,
        createdAt: true,
        profile: {
          select: {
            name: true,
            gender: true,
            heightCm: true,
            weightKg: true,
            goal: true,
            dailyCalorieGoal: true,
          },
        },
        weightLogs: {
          orderBy: { recordedAt: 'asc' },
          select: { weightKg: true, recordedAt: true },
        },
        mealLogs: {
          where: { loggedAt: { gte: startOfDay, lte: endOfDay } },
          orderBy: { loggedAt: 'desc' },
          select: {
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
      const todayTotals = client.mealLogs.reduce(
        (acc, m) => ({
          calories: acc.calories + Number(m.calories),
          protein: acc.protein + Number(m.protein),
          fat: acc.fat + Number(m.fat),
          carbs: acc.carbs + Number(m.carbs),
        }),
        { calories: 0, protein: 0, fat: 0, carbs: 0 },
      );

      const dailyGoal = client.profile?.dailyCalorieGoal ?? 2000;
      const mealsCount = client.mealLogs.length;
      const lastMealAt = client.mealLogs[0]?.loggedAt ?? null;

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

      return {
        id: client.id,
        email: client.email,
        telegramUsername: client.telegramUsername,
        name:
          client.profile?.name ||
          client.telegramUsername ||
          client.email.split('@')[0],
        gender: client.profile?.gender ?? null,
        heightCm: client.profile?.heightCm ?? null,
        currentWeightKg,
        startWeightKg,
        weightDelta,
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

    return client;
  }

  async getClientDetails(trainerUserId: string, clientId: string) {
    const client = await this.verifyClientOwnership(trainerUserId, clientId);

    const sevenDaysAgo = subDays(new Date(), 6);
    const startOfPeriod = new Date(
      `${format(sevenDaysAgo, 'yyyy-MM-dd')}T00:00:00.000Z`,
    );

    const [weightLogs, recentMeals] = await Promise.all([
      this.prisma.weightLog.findMany({
        where: { userId: client.id },
        orderBy: { recordedAt: 'desc' },
        take: 100,
      }),
      this.prisma.mealLog.findMany({
        where: {
          userId: client.id,
          loggedAt: { gte: startOfPeriod },
        },
        select: {
          calories: true,
          loggedAt: true,
        },
      }),
    ]);

    // Aggregate 7-day calorie history
    const dailyMap = new Map<string, { calories: number; mealsCount: number }>();
    for (let i = 0; i < 7; i++) {
      const d = format(subDays(new Date(), i), 'yyyy-MM-dd');
      dailyMap.set(d, { calories: 0, mealsCount: 0 });
    }
    for (const m of recentMeals) {
      const d = format(m.loggedAt, 'yyyy-MM-dd');
      const existing = dailyMap.get(d);
      if (existing) {
        existing.calories += Number(m.calories);
        existing.mealsCount += 1;
      }
    }

    const weeklySummary = Array.from(dailyMap.entries()).map(([date, val]) => ({
      date,
      calories: Math.round(val.calories),
      mealsCount: val.mealsCount,
    }));

    return {
      id: client.id,
      email: client.email,
      telegramUsername: client.telegramUsername,
      name:
        client.profile?.name ||
        client.telegramUsername ||
        client.email.split('@')[0],
      profile: client.profile
        ? {
            ...client.profile,
            weightKg: Number(client.profile.weightKg),
          }
        : null,
      weightHistory: weightLogs.map((w) => ({
        id: w.id,
        weightKg: Number(w.weightKg),
        note: w.note,
        recordedAt: w.recordedAt,
      })),
      weeklySummary,
    };
  }

  async getClientMeals(
    trainerUserId: string,
    clientId: string,
    date?: string,
  ) {
    const client = await this.verifyClientOwnership(trainerUserId, clientId);

    const targetDate = date ? new Date(date) : new Date();
    const dateStr = format(targetDate, 'yyyy-MM-dd');
    const startOfDay = new Date(`${dateStr}T00:00:00.000Z`);
    const endOfDay = new Date(`${dateStr}T23:59:59.999Z`);

    const logs = await this.prisma.mealLog.findMany({
      where: {
        userId: client.id,
        loggedAt: { gte: startOfDay, lte: endOfDay },
      },
      orderBy: { loggedAt: 'asc' },
    });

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
    };
  }
}
