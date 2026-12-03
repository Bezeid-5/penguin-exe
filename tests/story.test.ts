import { describe, expect, it } from 'vitest';
import { helpHtml } from '../src/ui/panels';
import { ENDING, STORY } from '../src/ui/story';

describe('story', () => {
  it('has the three intro cards from the spec, word for word', () => {
    expect(STORY).toEqual([
      'Un pingouin s’est échappé de son fichier…',
      '…et il a atterri en bas de cette page. Les titres, les listes, les boutons : tout lui sert de banquise.',
      'Aide-le à manger les 8 poissons cachés dans le texte, puis à planter son drapeau sur le grand titre.',
    ]);
    expect(ENDING).toBe('Le pingouin a pris la page. Il reviendra… sur la prochaine.');
  });
});

describe('helpHtml', () => {
  it('shows the three commands with keys on a keyboard', () => {
    const html = helpHtml(false, []);
    expect(html).toContain('Espace');
    expect(html).toContain('<kbd>E</kbd>');
    expect(html).not.toContain('Stick');
  });

  it('shows the touch controls on a touch screen', () => {
    const html = helpHtml(true, []);
    expect(html).toContain('Stick');
    expect(html).toContain('Saut');
    expect(html).not.toContain('Espace');
  });

  it('lists the tips already seen', () => {
    expect(helpHtml(false, ['link', 'wall'])).toContain('Contre le bord');
    expect(helpHtml(false, [])).not.toContain('Astuces');
  });
});
