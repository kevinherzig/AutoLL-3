import { copyToClipboard } from './clipboard';

function mockClipboard(writeText: jest.Mock) {
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText },
  });
}

describe('copyToClipboard()', () => {
  afterEach(() => {
    Reflect.deleteProperty(navigator, 'clipboard');
    jest.restoreAllMocks();
  });

  it('uses the async clipboard when it accepts the text', async () => {
    const writeText = jest.fn().mockResolvedValue(undefined);
    mockClipboard(writeText);
    await expect(copyToClipboard('autoll3k-topic')).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledWith('autoll3k-topic');
  });

  it('falls back to a hidden textarea when the clipboard rejects', async () => {
    mockClipboard(jest.fn().mockRejectedValue(new Error('NotAllowedError')));
    const exec = jest.fn().mockReturnValue(true);
    Object.defineProperty(document, 'execCommand', {
      configurable: true,
      value: exec,
    });
    await expect(copyToClipboard('autoll3k-topic')).resolves.toBe(true);
    expect(exec).toHaveBeenCalledWith('copy');
    expect(document.body.querySelector('textarea')).toBeNull();
  });
});
