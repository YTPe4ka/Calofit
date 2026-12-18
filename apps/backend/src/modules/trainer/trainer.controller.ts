import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { TrainerService } from './trainer.service';

@ApiTags('trainer')
@ApiBearerAuth()
@Controller('trainer')
export class TrainerController {
  constructor(private readonly trainerService: TrainerService) {}

  @Get('me')
  @ApiOperation({ summary: 'Профиль тренера и инвайт-код' })
  getTrainerProfile(
    @CurrentUser('id') userId: string,
    @Query('trainerId') trainerId?: string,
  ) {
    return this.trainerService.getTrainerProfile(userId, trainerId);
  }

  @Post('invite-code/regenerate')
  @ApiOperation({ summary: 'Перегенерировать инвайт-код тренера' })
  regenerateInviteCode(@CurrentUser('id') userId: string) {
    return this.trainerService.regenerateInviteCode(userId);
  }

  @Post('join')
  @ApiOperation({ summary: 'Привязаться к тренеру по инвайт-коду' })
  joinTrainer(
    @CurrentUser('id') userId: string,
    @Body() body: { inviteCode: string },
  ) {
    return this.trainerService.joinTrainer(userId, body?.inviteCode);
  }

  @Post('leave')
  @ApiOperation({ summary: 'Отвязаться от тренера' })
  leaveTrainer(@CurrentUser('id') userId: string) {
    return this.trainerService.leaveTrainer(userId);
  }

  @Get('my-summary')
  @ApiOperation({ summary: 'Серия дней (streak) и заметки тренера для участницы' })
  getMyClientSummary(@CurrentUser('id') userId: string) {
    return this.trainerService.getMyClientSummary(userId);
  }

  @Get('clients')
  @ApiOperation({ summary: 'Список участников тренера со сводкой за сегодня' })
  getClients(
    @CurrentUser('id') userId: string,
    @Query('query') query?: string,
    @Query('trainerId') trainerId?: string,
  ) {
    return this.trainerService.getClients(userId, query, trainerId);
  }

  @Post('remind-missing')
  @ApiOperation({ summary: 'Напомнить в Telegram всем, кто не ел сегодня' })
  remindMissingClients(@CurrentUser('id') userId: string) {
    return this.trainerService.remindMissingClients(userId);
  }

  @Get('clients/:clientId')
  @ApiOperation({ summary: 'Детали участника, streak и история веса' })
  getClientDetails(
    @CurrentUser('id') userId: string,
    @Param('clientId') clientId: string,
  ) {
    return this.trainerService.getClientDetails(userId, clientId);
  }

  @Get('clients/:clientId/meals')
  @ApiOperation({ summary: 'Рацион участника и заметки за выбранную дату' })
  getClientMeals(
    @CurrentUser('id') userId: string,
    @Param('clientId') clientId: string,
    @Query('date') date?: string,
  ) {
    return this.trainerService.getClientMeals(userId, clientId, date);
  }

  @Post('clients/:clientId/notes')
  @ApiOperation({ summary: 'Оставить комментарий тренера с пушем в Telegram' })
  addClientNote(
    @CurrentUser('id') userId: string,
    @Param('clientId') clientId: string,
    @Body() body: { date?: string; mealLogId?: string; message: string },
  ) {
    return this.trainerService.addClientNote(userId, clientId, body);
  }

  @Patch('clients/:clientId/goal')
  @ApiOperation({ summary: 'Вручную обновить норму калорий участницы' })
  updateClientCalorieGoal(
    @CurrentUser('id') userId: string,
    @Param('clientId') clientId: string,
    @Body() body: { dailyCalorieGoal: number },
  ) {
    return this.trainerService.updateClientCalorieGoal(
      userId,
      clientId,
      body?.dailyCalorieGoal,
    );
  }

  @Post('clients/:clientId/remind')
  @ApiOperation({ summary: 'Отправить напоминание в Telegram одной участнице' })
  remindClient(
    @CurrentUser('id') userId: string,
    @Param('clientId') clientId: string,
  ) {
    return this.trainerService.remindClient(userId, clientId);
  }

  @Post('clients/:clientId/praise')
  @ApiOperation({ summary: 'Отправить похвалу в Telegram участнице' })
  praiseClient(
    @CurrentUser('id') userId: string,
    @Param('clientId') clientId: string,
  ) {
    return this.trainerService.praiseClient(userId, clientId);
  }

  @Post('clients/:clientId/weekly-ai')
  @ApiOperation({ summary: 'Сгенерировать персональный AI-итог недели для участницы' })
  generateClientWeeklyAiReview(
    @CurrentUser('id') userId: string,
    @Param('clientId') clientId: string,
    @Body() body?: { locale?: string; sendToTelegram?: boolean },
  ) {
    return this.trainerService.generateClientWeeklyAiReview(
      userId,
      clientId,
      body?.locale,
      body?.sendToTelegram,
    );
  }
}
