import { Test, TestingModule } from '@nestjs/testing';
import { DuesConfigController } from './dues-config.controller';

describe('DuesConfigController', () => {
  let controller: DuesConfigController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [DuesConfigController],
    }).compile();

    controller = module.get<DuesConfigController>(DuesConfigController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
