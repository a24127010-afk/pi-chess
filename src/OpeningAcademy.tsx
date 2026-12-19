import { useMemo, useState } from "react";
import { Chess } from "chess.js";
import { RotateCcw, ChevronLeft, ChevronRight, GraduationCap } from "lucide-react";

const lessons = [
  {
    id: "italian",
    name: "الافتتاح الإيطالي",
    level: "مبتدئ",
    goal: "طوّر الحصان والفيل بسرعة، ثم أمّن الملك بالتبييت.",
    moves: ["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5", "c3", "Nf6", "d4"],
    notes: [
      "ابدأ بالسيطرة على وسط الرقعة وافتح الطريق للفيل والوزير.",
      "ردّ الأسود بالمثل ويسيطر على مربع مركزي.",
      "طوّر الحصان وهاجم بيدق e5.",
      "طوّر الأسود حصانه ويحمي بيدق الوسط.",
      "ضع الفيل على c4 لمهاجمة المربع f7 الضعيف.",
      "يطوّر الأسود الفيل ويستعد للتبييت.",
      "حضّر دعم بيدق d4 قبل فتح الوسط.",
      "طوّر الأسود حصانه ويضغط على الوسط.",
      "افتح الوسط واستفد من التطوير المبكر."
    ]
  },
  {
    id: "queens-gambit",
    name: "جامبيت الوزير",
    level: "متوسط",
    goal: "استخدم ضغط الأجنحة للسيطرة على الوسط وتطوير القطع.",
    moves: ["d4", "d5", "c4", "e6", "Nc3", "Nf6", "Bg5", "Be7"],
    notes: [
      "احتل مركز الرقعة ببيدق الوزير.",
      "يقابل الأسود ذلك ببيدق مركزي.",
      "اعرض بيدق c للضغط على بيدق d5.",
      "يدعم الأسود بيدق d5 ويفتح طريق الفيل.",
      "طوّر الحصان وزد الضغط على الوسط.",
      "يطوّر الأسود حصانه ويحمي المربعات المركزية.",
      "ثبّت الحصان واضغط على الدفاع.",
      "يفك الأسود التثبيت ويستعد للتبييت."
    ]
  },
  {
    id: "london",
    name: "نظام لندن",
    level: "مبتدئ",
    goal: "ابنِ تشكيلًا متينًا ومتكررًا مع تطوير هادئ.",
    moves: ["d4", "d5", "Bf4", "Nf6", "e3", "e6", "Nf3", "Bd6"],
    notes: [
      "ابدأ ببيدق الوزير للسيطرة على الوسط.",
      "يحجز الأسود مساحة مركزية.",
      "طوّر الفيل خارج سلسلة البيادق قبل e3.",
      "يطوّر الأسود حصانه نحو الوسط.",
      "ادعم الوسط وافتح طريق الفيل الآخر.",
      "يعزز الأسود مركزه ويفتح طريق الفيل.",
      "طوّر الحصان واستعد للتبييت.",
      "يعرض الأسود تبديل الفيل النشط."
    ]
  }
];

const glyphs: Record<string, string> = {
  wk: "♔", wq: "♕", wr: "♖", wb: "♗", wn: "♘", wp: "♙",
  bk: "♚", bq: "♛", br: "♜", bb: "♝", bn: "♞", bp: "♟"
};

export default function OpeningAcademy() {
  const [lessonId, setLessonId] = useState(lessons[0].id);
  const [step, setStep] = useState(0);
  const lesson = lessons.find(item => item.id === lessonId) ?? lessons[0];
  const game = useMemo(() => {
    const position = new Chess();
    lesson.moves.slice(0, step).forEach(move => position.move(move));
    return position;
  }, [lesson, step]);
  const rows = game.board();
  const currentNote = step === 0
    ? "ابدأ الدرس بالنقلة الأولى، ثم تابع الشرح خطوة بخطوة."
    : lesson.notes[step - 1];

  function chooseLesson(id: string) {
    setLessonId(id);
    setStep(0);
  }

  return (
    <section className="opening-academy" aria-label="أكاديمية الافتتاحيات">
      <div className="opening-academy-heading">
        <span><GraduationCap size={17} /> أكاديمية الافتتاحيات</span>
        <small>تدريب تفاعلي</small>
      </div>
      <label className="opening-select-label" htmlFor="opening-lesson">اختر درسًا</label>
      <select id="opening-lesson" value={lessonId} onChange={event => chooseLesson(event.target.value)}>
        {lessons.map(item => <option key={item.id} value={item.id}>{item.name} · {item.level}</option>)}
      </select>
      <div className="opening-board" role="img" aria-label={`رقعة تدريب، ${step} من ${lesson.moves.length} نقلات`}>
        {rows.flatMap((rank, row) => rank.map((piece, col) => (
          <div key={row + "-" + col} className={`opening-square ${(row + col) % 2 === 0 ? "opening-light" : "opening-dark"}`}>
            {piece ? glyphs[piece.color + piece.type] : ""}
          </div>
        )))}
      </div>
      <div className="opening-progress"><span>النقلة {step} من {lesson.moves.length}</span><span>{Math.round(step / lesson.moves.length * 100)}%</span></div>
      <div className="opening-progress-track"><span style={{ width: `${step / lesson.moves.length * 100}%` }} /></div>
      <p className="opening-note">{currentNote}</p>
      <div className="opening-last-move">{step > 0 ? `آخر نقلة: ${lesson.moves[step - 1]}` : "لم تبدأ بعد"}</div>
      <div className="opening-actions">
        <button type="button" onClick={() => setStep(value => Math.max(0, value - 1))} disabled={step === 0}><ChevronRight size={15} /> السابق</button>
        <button type="button" onClick={() => setStep(0)}><RotateCcw size={15} /> إعادة</button>
        <button type="button" onClick={() => setStep(value => Math.min(lesson.moves.length, value + 1))} disabled={step === lesson.moves.length}>التالي <ChevronLeft size={15} /></button>
      </div>
      {step === lesson.moves.length && <p className="opening-complete">أحسنت! أكملت هذا الافتتاح. أعد الدرس أو اختر افتتاحًا آخر.</p>}
      <p className="opening-goal">{lesson.goal}</p>
    </section>
  );
}
