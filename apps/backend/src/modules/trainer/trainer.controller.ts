import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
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
  getTrainerProfile(@CurrentUser('id') userId: string) {
    return this.trainerService.getTrainerProfile(userId);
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

  @Get('clients')
  @ApiOperation({ summary: 'Список участников тренера со сводкой за сегодня' })
  getClients(
    @CurrentUser('id') userId: string,
    @Query('query') query?: string,
  ) {
    return this.trainerService.getClients(userId, query);
  }

  @Get('clients/:clientId')
  @ApiOperation({ summary: 'Детали участника и история веса' })
  getClientDetails(
    @CurrentUser('id') userId: string,
    @Param('clientId') clientId: string,
  ) {
    return this.trainerService.getClientDetails(userId, clientId);
  }

  @Get('clients/:clientId/meals')
  @ApiOperation({ summary: 'Рацион участника за выбранную дату' })
  getClientMeals(
    @CurrentUser('id') userId: string,
    @Param('clientId') clientId: string,
    @Query('date') date?: string,
  ) {
    return this.trainerService.getClientMeals(userId, clientId, date);
  }
}
