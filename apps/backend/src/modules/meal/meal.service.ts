import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { format } from 'date-fns';
import { MealType } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AiService } from '../ai/ai.service';
import { StorageService } from '../storage/storage.service';
import { TelegramService } from '../telegram/telegram.service';
import { ConfirmMealDto } from './dto/confirm-meal.dto';

const JUNK_KEYWORDS = [
  'морожен', 'торт', 'пирожн', 'шоколад', 'бургер', 'пицц', 'фри', 'кола',
  'шаурм', 'пончик', 'чипс', 'сладк', 'конфет', 'газиров', 'фастфуд',
  'ice cream', 'cake', 'chocolate', 'burger', 'pizza', 'fries', 'donut',
  'muzqaymoq', 'tort', 'shokolad', 'gamburger', 'pitsa', 'shaurma', 'kola',
];

@Injectable()
export class MealService {
  constructor(
    private prisma: PrismaService,
    private aiService: AiService,
    private storageService: StorageService,
    private telegramService: TelegramService,
  ) {}

  private isJunkOrSweetFood(foodName: string): boolean {
    const lower = (foodName || '').toLowerCase();
    return JUNK_KEYWORDS.some((kw) => lower.includes(kw));
  }

  async detectTimezoneAndMealType(ip?: string, tzOffsetMinutes?: number) {
    let country = 'Unknown';
    let timezone = 'Asia/Tashkent';
    let offsetSeconds = 5 * 3600; // Default UTC+5 (Uzbekistan/Kazakhstan)

    if (tzOffsetMinutes !== undefined && !isNaN(tzOffsetMinutes)) {
      offsetSeconds = tzOffsetMinutes * 60;
    }

    const cleanIp = (ip || '').replace(/^::ffff:/, '').trim();
    const isPrivateIp =
      !cleanIp ||
      cleanIp === '127.0.0.1' ||
      cleanIp === '::1' ||
      cleanIp.startsWith('10.') ||
      cleanIp.startsWith('192.168.') ||
      cleanIp.startsWith('172.16.');

    if (!isPrivateIp) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 1500);
        const res = await fetch(
          `http://ip-api.com/json/${cleanIp}?fields=status,country,timezone,offset`,
          { signal: controller.signal },
        );
        clearTimeout(timer);
        if (res.ok) {
          const geo = await res.json();
          if (geo?.status === 'success') {
            country = geo.country || country;
            timezone = geo.timezone || timezone;
            if (typeof geo.offset === 'number') {
              offsetSeconds = geo.offset;
            }
          }
        }
      } catch {
        // fallback to offsetSeconds / default
      }
    }

    const localNow = new Date(Date.now() + offsetSeconds * 1000);
    const localHour = localNow.getUTCHours();

    let suggestedMealType: MealType = MealType.SNACK;
    if (localHour >= 5 && localHour < 11) {
      suggestedMealType = MealType.BREAKFAST;
    } else if (localHour >= 11 && localHour < 16) {
      suggestedMealType = MealType.LUNCH;
    } else if (localHour >= 18 && localHour < 23) {
      suggestedMealType = MealType.DINNER;
    } else {
      suggestedMealType = MealType.SNACK;
    }

    const isLateNight = localHour >= 23 || localHour < 5;

    return {
      country,
      timezone,
      localHour,
      suggestedMealType,
      isLateNight,
    };
  }

  async analyze(userId: string, file: Express.Multer.File, locale?: string) {
    // 1. Storage ga yuklash (с fallback-ом при ошибках хранилища)
    let storageKey = '';
    try {
      const res = await this.storageService.upload(
        file.buffer,
        file.mimetype,
        userId,
      );
      storageKey = res.storageKey;
    } catch (err: any) {
      storageKey = `${userId}/${Date.now()}.jpg`;
    }

    // 2. AI tahlil
    const nutrition = await this.aiService.analyzeFood(
      file.buffer,
      file.mimetype,
      locale,
    );

    // 3. MealAnalysis DB ga saqlash
    const analysis = await this.prisma.mealAnalysis.create({
      data: {
        userId,
        storageKey,
        foodName: nutrition.foodName,
        portionSize: nutrition.portionSize,
        calories: nutrition.calories,
        protein: nutrition.protein,
        fat: nutrition.fat,
        carbs: nutrition.carbs,
        confidenceScore: nutrition.confidenceScore,
        ingredients: nutrition.ingredients,
        healthAdvice: nutrition.healthAdvice,
        portionBreakdown: nutrition.portionBreakdown,
        isConfirmed: false,
      },
    });

    // 4. Signed URL generatsiya
    let imageUrl = '';
    try {
      imageUrl = await this.storageService.getSignedUrl(storageKey);
    } catch {}

    return {
      analysisId: analysis.id,
      imageUrl,
      nutrition,
      warning:
        nutrition.confidenceScore < 0.6
          ? 'AI natijasi ishonchli emas. Iltimos, qiymatlarni tekshiring.'
          : null,
    };
  }

  // ─── Confirm ──────────────────────────────────────────
  async confirm(
    userId: string,
    dto: ConfirmMealDto,
    ip?: string,
    tzOffsetMinutes?: number,
  ) {
    // 1. Analysis topish
    const analysis = await this.prisma.mealAnalysis.findUnique({
      where: { id: dto.analysisId },
      select: {
        id: true,
        userId: true,
        isConfirmed: true,
        storageKey: true,
        ingredients: true,
        healthAdvice: true,
        portionBreakdown: true,
      },
    });

    if (!analysis) {
      throw new NotFoundException({
        error: 'NOT_FOUND',
        message: 'Tahlil topilmadi',
      });
    }

    // 2. Egasilikni tekshirish
    if (analysis.userId !== userId) {
      throw new ForbiddenException({
        error: 'FORBIDDEN',
        message: "Ruxsat yo'q",
      });
    }

    // 3. Allaqachon tasdiqlanganmi?
    if (analysis.isConfirmed) {
      throw new ConflictException({
        error: 'ALREADY_CONFIRMED',
        message: 'Bu tahlil allaqachon tasdiqlangan',
      });
    }

    // 4. Signed URL for log
    const imageUrl = await this.storageService.getSignedUrl(
      analysis.storageKey,
    );

    const geoInfo = await this.detectTimezoneAndMealType(ip, tzOffsetMinutes);
    const resolvedMealType = dto.mealType ?? geoInfo.suggestedMealType;

    // 5. Transaction: analysis update + meal log create
    const mealLog = await this.prisma.$transaction(async (tx) => {
      await tx.mealAnalysis.update({
        where: { id: dto.analysisId },
        data: { isConfirmed: true },
      });

      return tx.mealLog.create({
        data: {
          userId,
          analysisId: dto.analysisId,
          mealType: resolvedMealType,
          foodName: dto.foodName,
          portionSize: dto.portionSize,
          calories: dto.calories,
          protein: dto.protein,
          fat: dto.fat,
          carbs: dto.carbs,
          imageUrl,
          ingredients: analysis.ingredients,
          healthAdvice: analysis.healthAdvice,
          portionBreakdown: analysis.portionBreakdown,
        },
      });
    });

    // 6. Smart Behavior Feedback & Trainer Alert (late night / junk / praise)
    let behaviorFeedback: {
      type: 'LATE_NIGHT' | 'MOTIVATE' | 'PRAISE';
      message: string;
    } | null = null;

    if (geoInfo.isLateNight) {
      behaviorFeedback = {
        type: 'LATE_NIGHT',
        message:
          '🌙 Ночной приём пищи! Старайся не есть перед сном — завтра утром ждём тебя с лёгким завтраком 💚',
      };

      const userWithTrainer = await this.prisma.user.findUnique({
        where: { id: userId },
        select: {
          email: true,
          telegramUsername: true,
          profile: { select: { name: true } },
          trainer: { select: { telegramChatId: true } },
        },
      });
      if (userWithTrainer?.trainer?.telegramChatId) {
        const clientName =
          userWithTrainer.profile?.name ||
          userWithTrainer.telegramUsername ||
          userWithTrainer.email;
        await this.telegramService.sendDirectNotification(
          userWithTrainer.trainer.telegramChatId,
          `🌙 <b>Ночной приём пищи!</b>\nУчастница <b>${clientName}</b> только что записала: «${dto.foodName}» (${Math.round(dto.calories)} ккал) в ${geoInfo.localHour}:00.\nСамое время мягко поддержать и мотивировать!`,
        );
      }
    } else if (this.isJunkOrSweetFood(dto.foodName)) {
      behaviorFeedback = {
        type: 'MOTIVATE',
        message:
          '🍦 Вкусняшка учтена! Главное — баланс. Следующий приём пищи сделай богатым белком и овощами 💪',
      };
    } else {
      behaviorFeedback = {
        type: 'PRAISE',
        message:
          '🌟 Отличный выбор! Так держать — ты уверенно двигаешься к своей цели 💚',
      };
    }

    return {
      ...mealLog,
      behaviorFeedback,
      detectedTimezone: geoInfo.timezone,
    };
  }

  // ─── Daily Logs ───────────────────────────────────────
  async getDailyLogs(userId: string, date?: string) {
    const targetDate = date ? new Date(date) : new Date();
    const dateStr = format(targetDate, 'yyyy-MM-dd');

    const startOfDay = new Date(`${dateStr}T00:00:00.000Z`);
    const endOfDay = new Date(`${dateStr}T23:59:59.999Z`);

    const [profile, logs] = await Promise.all([
      this.prisma.profile.findUnique({
        where: { userId },
        select: { dailyCalorieGoal: true },
      }),
      this.prisma.mealLog.findMany({
        where: {
          userId,
          loggedAt: { gte: startOfDay, lte: endOfDay },
        },
        orderBy: { loggedAt: 'asc' },
      }),
    ]);

    const rawSummary = logs.reduce(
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

    const dailyCalorieGoal = profile?.dailyCalorieGoal ?? 2000;

    const summary = {
      totalCalories: Math.round(rawSummary.totalCalories * 100) / 100,
      totalProtein: Math.round(rawSummary.totalProtein * 100) / 100,
      totalFat: Math.round(rawSummary.totalFat * 100) / 100,
      totalCarbs: Math.round(rawSummary.totalCarbs * 100) / 100,
      logCount: rawSummary.logCount,
      dailyCalorieGoal,
      remainingCalories: Math.max(
        0,
        dailyCalorieGoal - rawSummary.totalCalories,
      ),
      diffCalories:
        Math.round((rawSummary.totalCalories - dailyCalorieGoal) * 100) / 100,
    };

    return { date: dateStr, summary, logs };
  }

  // ─── Delete Log ───────────────────────────────────────
  async deleteLog(userId: string, logId: string) {
    const log = await this.prisma.mealLog.findUnique({
      where: { id: logId },
      select: { id: true, userId: true },
    });

    if (!log) {
      throw new NotFoundException({
        error: 'NOT_FOUND',
        message: 'Ovqat logi topilmadi',
      });
    }

    if (log.userId !== userId) {
      throw new ForbiddenException({
        error: 'FORBIDDEN',
        message: "Ruxsat yo'q",
      });
    }

    await this.prisma.mealLog.delete({ where: { id: logId } });
  }
}
