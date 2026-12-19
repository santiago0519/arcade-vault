-- SPEC 08 — Alta de 'tetris' en el catálogo. Las puntuaciones usan public.scores.

insert into public.games
  (id, title, short_description, long_description, category, cover, color, sort_order)
values
  ('tetris', 'TETRIS',
   'Encaja las piezas, completa líneas y no llegues arriba.',
   'Ocho piezas caen sobre un tablero de 10×20, entre ellas la tuerca, un anillo con el centro hueco. Muévelas, gíralas o déjalas caer de golpe para completar líneas. Cada diez líneas sube el nivel y la caída se acelera.',
   'PUZZLE', 'cover-tetris', 'magenta', 1);
