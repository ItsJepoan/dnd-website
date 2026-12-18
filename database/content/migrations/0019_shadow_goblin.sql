UPDATE article
SET detail = json_set(
  json_remove(detail, '$.facts.Parent'),
  '$.facts.Abilities', 'DEX +2, CHA +1',
  '$.facts.Darkvision', '60 ft.',
  '$.facts.Languages', 'Goblin, Umbral'
)
WHERE id = '2014-Species-shadow-goblin-ebon';
