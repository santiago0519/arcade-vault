-- SPEC 08 — La tuerca queda fuera del juego: la descripción pasa a siete piezas.

update public.games
set long_description = 'Siete piezas caen sobre un tablero de 10×20. Muévelas, gíralas o déjalas caer de golpe para completar líneas. Cada diez líneas sube el nivel y la caída se acelera.'
where id = 'tetris';
