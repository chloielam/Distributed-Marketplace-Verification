import { Body, Controller, Delete, Get, Post } from '@nestjs/common';
import { UpdateExperimentFaultsDto } from './dto/update-experiment-faults.dto';
import { ExperimentControlService } from './experiment-control.service';

@Controller('test-support/faults')
export class ExperimentControlController {
  constructor(private readonly experiments: ExperimentControlService) {}

  @Get()
  getFaultState() {
    return this.experiments.getState();
  }

  @Post()
  updateFaultState(@Body() dto: UpdateExperimentFaultsDto) {
    return this.experiments.updateState(dto);
  }

  @Delete()
  resetFaultState() {
    return this.experiments.resetState();
  }
}
