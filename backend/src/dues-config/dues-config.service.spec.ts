import { Test, TestingModule } from '@nestjs/testing';
import { DuesConfigService } from './dues-config.service';

describe('DuesConfigService', () => {
  let service: DuesConfigService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [DuesConfigService],
    }).compile();

    service = module.get<DuesConfigService>(DuesConfigService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
