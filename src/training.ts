export type TrainingLevel = "beginner" | "novice" | "intermediate" | "advanced" | "expert" | "professional";

export const trainingLevels: { value: TrainingLevel; label: string }[] = [
  { value: "beginner", label: "مبتدئ" },
  { value: "novice", label: "مبتدئ متقدم" },
  { value: "intermediate", label: "متوسط" },
  { value: "advanced", label: "متقدم" },
  { value: "expert", label: "خبير" },
  { value: "professional", label: "محترف" }
];

export const trainingDepth: Record<TrainingLevel, number> = {
  beginner: 4, novice: 6, intermediate: 9, advanced: 12, expert: 15, professional: 18
};

export const trainingSkill: Record<TrainingLevel, number> = {
  beginner: 0, novice: 3, intermediate: 7, advanced: 12, expert: 17, professional: 20
};

export const trainingGoal: Record<TrainingLevel, string> = {
  beginner: "تعلّم حماية القطع وتطويرها والسيطرة على الوسط.",
  novice: "تدرّب على رؤية تهديد الخصم وحساب نقلة واحدة للأمام.",
  intermediate: "اكتشف الشوكة والتثبيت والهجوم المكتشف والقطع غير المحمية.",
  advanced: "خطّط لعدة نقلات وحسّن وضع القطع ونهايات اللعب.",
  expert: "وازن بين المبادرة والبنية البيدقية واحسب الخطوط المرشحة.",
  professional: "تدرّب على الحساب العميق وتحويل التفوق والدفاع الدقيق."
};
