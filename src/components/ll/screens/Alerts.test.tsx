import { fireEvent, render, screen, waitFor } from '@/testing';

import Alerts from './Alerts';

describe('Alerts', () => {
  beforeEach(() => localStorage.clear());

  it('offers the tones, a continuous switch, and ntfy setup', async () => {
    render(<Alerts />);
    expect(screen.getByRole('heading', { name: 'Alerts' })).toBeInTheDocument();
    expect(screen.getByLabelText('Siren')).toBeChecked();
    expect(screen.getByLabelText('Chime')).not.toBeChecked();
    expect(screen.getAllByRole('button', { name: 'Preview' })).toHaveLength(6);
    expect(screen.getByLabelText('Continuous tone')).not.toBeChecked();
    expect(screen.getByLabelText('Tone only')).toBeChecked();
    expect(screen.getByText(/silent switch mutes/)).toBeVisible();
    expect(
      screen.getByRole('checkbox', { name: /moved to a new time/ })
    ).toBeChecked();
    expect(
      screen.getByRole('checkbox', { name: /unavailable to available/ })
    ).toBeChecked();
    expect(
      screen.getByRole('checkbox', { name: /better time appears/ })
    ).toBeChecked();
    fireEvent.click(
      screen.getByRole('button', { name: 'Generate private topic' })
    );
    const topic = (screen.getByLabelText('ntfy topic') as HTMLInputElement)
      .value;
    expect(topic).toMatch(/^autoll3k-[a-z0-9]{22}$/);
    expect(screen.getByRole('radio', { name: /^Both/ })).toBeChecked();

    const writeText = jest.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(topic));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Copied' })).toBeVisible()
    );
  });
});
