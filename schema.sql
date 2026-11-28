--Meme si firebase est une base NoSql, ceci est pour schematiser.

-- ---------- UTILISATEUR ----------
CREATE TABLE utilisateur (
    id_user        SERIAL PRIMARY KEY,
    email          VARCHAR(255) NOT NULL UNIQUE,
    mot_de_passe   VARCHAR(255) NOT NULL,          -- hash (bcrypt/argon2), jamais en clair
    nom            VARCHAR(100) NOT NULL,
    prenom         VARCHAR(100) NOT NULL,
    date_creation  TIMESTAMP NOT NULL DEFAULT NOW()
);

-- ---------- PERIODE ----------
CREATE TABLE periode_tache (
    id_periode  SERIAL PRIMARY KEY,
    code        VARCHAR(20) NOT NULL UNIQUE,
    libelle     VARCHAR(50) NOT NULL
);

INSERT INTO periode_tache (code, libelle) VALUES
    ('PONCTUELLE',   'Ponctuelle (datée)'),
    ('JOURNALIERE',  'Journalière'),
    ('HEBDOMADAIRE', 'Hebdomadaire'),
    ('MENSUELLE',    'Mensuelle'),
    ('ANNUELLE',     'Annuelle');

-- ---------- CATEGORIE ----------
CREATE TABLE categorie (
    id_categorie  SERIAL PRIMARY KEY,
    libelle       VARCHAR(50) NOT NULL UNIQUE
);

INSERT INTO categorie (libelle) VALUES
    ('Urgent'), ('Important'), ('Pas important');

-- ---------- TACHE (définition) ----------
CREATE TABLE tache (
    id_tache       SERIAL PRIMARY KEY,
    id_user        INT NOT NULL REFERENCES utilisateur(id_user) ON DELETE CASCADE,
    id_periode     INT NOT NULL REFERENCES periode_tache(id_periode),
    id_categorie   INT REFERENCES categorie(id_categorie),
    libelle        VARCHAR(150) NOT NULL,
    description    TEXT,
    valeur         INT NOT NULL DEFAULT 1 CHECK (valeur >= 0),   -- poids/points de la tâche
    date_creation  TIMESTAMP NOT NULL DEFAULT NOW(),
    date_echeance  DATE,               -- utilisée pour les tâches ponctuelles
    actif          BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE INDEX idx_tache_user ON tache(id_user);

-- ---------- OCCURRENCE (une instance de tâche pour une période donnée) ----------
-- date_periode = 1er jour de la période :
--   journalière  -> le jour lui-même
--   hebdomadaire -> le lundi
--   mensuelle    -> le 1er du mois
--   annuelle     -> le 1er janvier
--   ponctuelle   -> la date prévue
CREATE TABLE occurrence_tache (
    id_occurrence     SERIAL PRIMARY KEY,
    id_tache          INT NOT NULL REFERENCES tache(id_tache) ON DELETE CASCADE,
    date_periode      DATE NOT NULL,
    date_debut        TIMESTAMP,        -- quand l'utilisateur a commencé (optionnel)
    date_completion   TIMESTAMP,        -- NULL = non terminée
    UNIQUE (id_tache, date_periode)
);

CREATE INDEX idx_occ_tache_date ON occurrence_tache(id_tache, date_periode);

-- =====================================================
-- VUES POUR LE DASHBOARD
-- =====================================================

-- Review : durée de complétion par occurrence
CREATE VIEW v_duree_completion AS
SELECT
    o.id_occurrence,
    t.id_user,
    t.id_tache,
    t.libelle,
    o.date_periode,
    o.date_completion,
    o.date_completion - COALESCE(o.date_debut, o.date_periode::timestamp) AS duree
FROM occurrence_tache o
JOIN tache t ON t.id_tache = o.id_tache
WHERE o.date_completion IS NOT NULL;

-- Taux de complétion par utilisateur et par jour
CREATE VIEW v_completion_journaliere AS
SELECT
    t.id_user,
    o.date_periode AS jour,
    COUNT(*) AS total,
    COUNT(o.date_completion) AS terminees,
    ROUND(100.0 * COUNT(o.date_completion) / COUNT(*), 1) AS taux_completion
FROM occurrence_tache o
JOIN tache t ON t.id_tache = o.id_tache
JOIN periode_tache p ON p.id_periode = t.id_periode
WHERE p.code = 'JOURNALIERE'
GROUP BY t.id_user, o.date_periode;

-- Streak par tâche journalière : jours consécutifs complétés
-- (méthode "gaps and islands")
CREATE VIEW v_streak_tache AS
WITH jours AS (
    SELECT
        o.id_tache,
        o.date_periode,
        o.date_periode - (ROW_NUMBER() OVER (
            PARTITION BY o.id_tache ORDER BY o.date_periode
        ))::int AS grp
    FROM occurrence_tache o
    JOIN tache t ON t.id_tache = o.id_tache
    JOIN periode_tache p ON p.id_periode = t.id_periode
    WHERE p.code = 'JOURNALIERE'
      AND o.date_completion IS NOT NULL
)
SELECT
    id_tache,
    MIN(date_periode) AS debut_streak,
    MAX(date_periode) AS fin_streak,
    COUNT(*)          AS longueur,
    (MAX(date_periode) >= CURRENT_DATE - 1) AS en_cours   -- vrai si aujourd'hui ou hier inclus
FROM jours
GROUP BY id_tache, grp;
