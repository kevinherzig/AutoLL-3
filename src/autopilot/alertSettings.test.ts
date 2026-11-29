import {
  generateNtfyTopic,
  loadAlertPrefs,
  resolvedChannel,
  saveAlertPrefs,
} from './alertSettings';

describe('alert prefs', () => {
  beforeEach(() => localStorage.clear());

  it('uses the siren and the tone until a topic exists', () => {
    expect(loadAlertPrefs()).toMatchObject({
      tone: 'siren',
      continuous: false,
      channel: 'auto',
      ntfyTopic: '',
    });
    expect(resolvedChannel(loadAlertPrefs())).toBe('tone');
  });

  it('uses both once a topic is saved and the choice is still automatic', () => {
    saveAlertPrefs({
      tone: 'klaxon',
      continuous: true,
      channel: 'auto',
      ntfyTopic: 'autoll3k-abcdefghijklmnopqrstuv',
    });
    expect(resolvedChannel(loadAlertPrefs())).toBe('both');
  });

  it('keeps an explicit tone-only choice after a topic is saved', () => {
    saveAlertPrefs({
      tone: 'siren',
      continuous: false,
      channel: 'tone',
      ntfyTopic: 'autoll3k-abcdefghijklmnopqrstuv',
    });
    expect(resolvedChannel(loadAlertPrefs())).toBe('tone');
  });

  it('makes a private topic of the expected shape', () => {
    expect(generateNtfyTopic()).toMatch(/^autoll3k-[a-z0-9]{22}$/);
  });
});
