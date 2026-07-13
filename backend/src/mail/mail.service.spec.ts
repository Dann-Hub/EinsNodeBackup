import { MailService } from './mail.service';

describe('MailService', () => {
  let service: MailService;
  let fetchMock: jest.Mock;
  const realFetch = global.fetch;

  beforeEach(() => {
    service = new MailService();
    fetchMock = jest.fn().mockResolvedValue({ ok: true });
    global.fetch = fetchMock as unknown as typeof fetch;
    process.env.BREVO_API_KEY = 'brevo-key';
    process.env.MAIL_FROM = 'GESA-UENR <no-reply@gesauenr.com>';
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
      sender: { name: 'GESA-UENR', email: 'no-reply@gesauenr.com' },
      to: [{ email: 'a@b.c' }],
      subject: 'Hi',
      htmlContent: '<p>x</p>',
    });
  });

  it('accepts a bare address MAIL_FROM (no display name)', async () => {
    process.env.MAIL_FROM = 'no-reply@gesauenr.com';

    await service.send('a@b.c', 'Hi', '<p>x</p>');

    const body = JSON.parse(
      (fetchMock.mock.calls[0][1] as RequestInit).body as string,
    ) as { sender: object };
    expect(body.sender).toEqual({ email: 'no-reply@gesauenr.com' });
  });

  it('returns false when Brevo rejects the request', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 401,
      text: () => Promise.resolve('unauthorized'),
    });

    await expect(service.send('a@b.c', 'Hi', '<p>x</p>')).resolves.toBe(false);
  });
});
