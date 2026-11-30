import kvdb from '@/kvdb';
import { storageKey } from '@/storageNamespace';
import { render, screen } from '@/testing';

import StartupErrorBoundary from './StartupError';

function Boom(): null {
  throw new Error('settings were not an object');
}

describe('StartupErrorBoundary', () => {
  beforeEach(() => {
    localStorage.clear();
    document.getElementById('autoll-failure')?.remove();
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('shows the error and can clear this build’s settings', () => {
    kvdb.set(storageKey('alerts'), 'nope');
    localStorage.setItem('disney.guestSession', 'keep');
    render(
      <StartupErrorBoundary>
        <Boom />
      </StartupErrorBoundary>
    );
    expect(screen.getByRole('alert')).toHaveTextContent(
      'settings were not an object'
    );
    expect(
      screen.getByRole('button', { name: 'Copy error' })
    ).toBeInTheDocument();
    screen.getByRole('button', { name: 'Reset AutoLL settings' }).click();
    expect(kvdb.get(storageKey('alerts'))).toBeUndefined();
    expect(localStorage.getItem('disney.guestSession')).toBe('keep');
    expect(screen.getByRole('alert')).toHaveTextContent('Settings cleared');
  });
});
