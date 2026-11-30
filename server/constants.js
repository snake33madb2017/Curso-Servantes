'use strict';

const TAREAS = [
  {
    id: 1,
    codigo: 'T1',
    nombre: 'Gobierno, legislación y participación ciudadana',
    nombreCorto: 'Gobierno y Leyes',
    descripcion: 'Constitución, poderes del Estado, Corona, Cortes Generales, elecciones y administraciones públicas.',
    color: '#1B365D',
    colorSoft: '#EDF2F8',
    pesoSimulacro: 10,
    icono: 'landmark'
  },
  {
    id: 2,
    codigo: 'T2',
    nombre: 'Derechos y deberes fundamentales',
    nombreCorto: 'Derechos y Deberes',
    descripcion: 'Libertades públicas, igualdad, protección social, deberes fiscales y garantías constitucionales.',
    color: '#8B2635',
    colorSoft: '#F9ECEE',
    pesoSimulacro: 3,
    icono: 'scale'
  },
  {
    id: 3,
    codigo: 'T3',
    nombre: 'Organización territorial y geografía',
    nombreCorto: 'Territorio y Geografía',
    descripcion: 'Comunidades y Ciudades Autónomas, provincias, relieve, ríos, clima e islas de España.',
    color: '#1E6B52',
    colorSoft: '#E8F4EF',
    pesoSimulacro: 2,
    icono: 'compass'
  },
  {
    id: 4,
    codigo: 'T4',
    nombre: 'Cultura e historia',
    nombreCorto: 'Cultura e Historia',
    descripcion: 'Literatura, arte, cine, gastronomía, fiestas tradicionales, lenguas oficiales e hitos históricos.',
    color: '#5B3765',
    colorSoft: '#F3ECF6',
    pesoSimulacro: 3,
    icono: 'book'
  },
  {
    id: 5,
    codigo: 'T5',
    nombre: 'Sociedad española',
    nombreCorto: 'Sociedad Española',
    descripcion: 'Trámites cotidianos, sanidad, educación, vivienda, transporte, horarios y convivencia.',
    color: '#A67C2E',
    colorSoft: '#FBF5E8',
    pesoSimulacro: 7,
    icono: 'users'
  }
];

const TAREAS_BY_ID = Object.fromEntries(TAREAS.map((t) => [t.id, t]));

const DAILY_GOALS = [
  { id: 'relajado', label: 'Relajado', minutes: 5, questions: 10, description: '5 min · 10 preguntas al día' },
  { id: 'normal', label: 'Normal', minutes: 10, questions: 20, description: '10 min · 20 preguntas al día' },
  { id: 'intenso', label: 'Intenso', minutes: 15, questions: 30, description: '15 min · 30 preguntas al día' }
];

const SIMULACRO_CONFIG = {
  totalQuestions: 25,
  passingScore: 15, // 60% mínimo oficial para APTO
  durationSeconds: 45 * 60 // 45 minutos
};

const XP_RULES = {
  correctAnswer: 10,
  wrongAnswer: 2, // Pequeño reconocimiento al esfuerzo
  sessionBonus: 20,
  dailyGoalBonus: 35,
  simulacroPassBonus: 60
};

module.exports = {
  TAREAS,
  TAREAS_BY_ID,
  DAILY_GOALS,
  SIMULACRO_CONFIG,
  XP_RULES
};
