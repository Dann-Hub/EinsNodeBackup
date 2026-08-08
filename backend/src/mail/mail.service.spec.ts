import { MailService } from './mail.service';
import { SettingsService } from '../settings/settings.service';

describe('MailService', () => {
  let service: MailService;
  let fetchMock: jest.Mock;
  let getBranding: jest.Mock;
  const realFetch = global.fetch;

  beforeEach(() => {
    getBranding = jest.fn().mockResolvedValue({
      'brand.name': 'Riverside Alumni',
      'brand.siteUrl': 'https://riverside.example',
      'brand.color.primary': '#123456',
    });
    service = new MailService({
      getBranding,
    } as unknown as SettingsService);
    fetchMock = jest.fn().mockResolvedValue({ ok: true });
    global.fetch = fetchMock;
    process.env.BREVO_API_KEY = 'brevo-key';
    process.env.MAIL_FROM = 'Configured Name <no-reply@example.org>';
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    global.fetch = realFetch;
    delete process.env.BREVO_API_KEY;
    delete process.env.MAIL_FROM;
    jest.restoreAllMocks();
  });

  const sentBody = () =>
    JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string) as {
      sender: { name?: string; email: string };
      subject: string;
      htmlContent: string;
    };

  it('is a no-op returning false when not configured', async () => {
    delete process.env.BREVO_API_KEY;

    await expect(service.send('a@b.c', 'Hi', '<p>x</p>')).resolves.toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('posts to Brevo with the parsed sender name and address', async () => {
    await expect(service.send('a@b.c', 'Hi', '<p>x</p>')).resolves.toBe(true);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    expect((init.headers as Record<string, string>)['api-key']).toBe(
      'brevo-key',
    );
    expect(JSON.parse(init.body as string)).toEqual({
      sender: { name: 'Configured Name', email: 'no-reply@example.org' },
      to: [{ email: 'a@b.c' }],
      subject: 'Hi',
      htmlContent: '<p>x</p>',
    });
  });

  it('accepts a bare address MAIL_FROM (no display name)', async () => {
    process.env.MAIL_FROM = 'no-reply@example.org';

    await service.send('a@b.c', 'Hi', '<p>x</p>');

    expect(sentBody().sender).toEqual({ email: 'no-reply@example.org' });
  });

  it('returns false when Brevo rejects the request', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 401,
      text: () => Promise.resolve('unauthorized'),
    });

    await expect(service.send('a@b.c', 'Hi', '<p>x</p>')).resolves.toBe(false);
  });

  describe('sendBranded', () => {
    it('names the sender after the association when MAIL_FROM is a bare address', async () => {
      process.env.MAIL_FROM = 'no-reply@example.org';

      await service.sendBranded('a@b.c', (brand) => ({
        subject: `Welcome to ${brand['brand.name']}`,
        html: '<p>x</p>',
      }));

      const body = sentBody();
      expect(body.sender).toEqual({
        name: 'Riverside Alumni',
        email: 'no-reply@example.org',
      });
      expect(body.subject).toBe('Welcome to Riverside Alumni');
    });

    it('lets an explicit MAIL_FROM display name win over the brand name', async () => {
      await service.sendBranded('a@b.c', () => ({
        subject: 'Hi',
        html: '<p>x</p>',
      }));

      expect(sentBody().sender).toEqual({
        name: 'Configured Name',
        email: 'no-reply@example.org',
      });
    });

    // A reset link the user is waiting on must not be lost because a settings
    // read failed — the email still goes out, just without branding.
    it('still sends when branding cannot be resolved', async () => {
      getBranding.mockRejectedValue(new Error('db down'));

      await expect(
        service.sendBranded('a@b.c', (brand) => ({
          subject: brand['brand.name'] ?? 'Fallback subject',
          html: '<p>x</p>',
        })),
      ).resolves.toBe(true);

      expect(sentBody().subject).toBe('Fallback subject');
    });
  });
});
