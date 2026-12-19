-- SPEC 09 — Alta de 'arkanoid' en el catálogo. Las puntuaciones usan public.scores.

insert into public.games
  (id, title, short_description, long_description, category, cover, color, sort_order)
values
  ('arkanoid', 'ARKANOID',
   'Devuelve la pelota y rompe todos los bloques.',
   'Mueve la pala para que la pelota no caiga y rompe todos los bloques de cada nivel. Son cinco niveles con patrones distintos, y la pelota va más rápido en cada uno. Tienes tres vidas para completarlos.',
   'ARCADE', 'cover-arkanoid', 'yellow', 2);
