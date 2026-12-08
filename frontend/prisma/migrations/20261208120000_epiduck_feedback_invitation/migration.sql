-- EpiDuck's default line for the moment he asks what the talent thought of an
-- event (#566), readable id as in 20261122075435_add_mascot. The event's name
-- is written above it and the two answers under it, so it names neither, and it
-- reads true while the event runs as two weeks after.
INSERT INTO "Mascot_Line" ("id", "momentKey", "text", "updatedAt")
VALUES
  ('mln_feedback_invite_avis', 'feedbackInvite', 'Tu me donnes ton avis, {prenom} ? Ça prend deux minutes.', CURRENT_TIMESTAMP);
