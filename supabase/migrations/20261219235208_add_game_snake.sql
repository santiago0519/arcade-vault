-- SPEC 10 — Alta de 'snake' en el catálogo. Las puntuaciones usan public.scores.

insert into public.games
  (id, title, short_description, long_description, category, cover, color, sort_order)
values
  ('snake', 'SNAKE',
   'Come, crece y no choques con nada.',
   'Guía a la serpiente por el tablero y come todo lo que aparezca. Con cada bocado crece un poco más. Cada cinco bocados sube el nivel: la serpiente va más rápido y cada bocado vale más. Si chocas con una pared o con tu propio cuerpo, se acaba la partida.',
   'ARCADE', 'cover-snake', 'green', 3);
