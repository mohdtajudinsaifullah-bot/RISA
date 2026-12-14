"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";

interface ProgramItem {
  nama: string;
  tarikhMula: string;
  tarikhTamat: string;
  lokasi: string;
  file: File | null;
  fileName: string;
}

const createEmptyProgram = (): ProgramItem => ({
  nama: "",
  tarikhMula: "",
  tarikhTamat: "",
  lokasi: "",
  file: null,
  fileName: "",
});

export default function JawabKajian() {
  const params = useParams();
  const surveyId = params.id as string;

  const [survey, setSurvey] = useState<any>(null);
  const [questions, setQuestions] = useState<any[]>([]);
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [otherTexts, setOtherTexts] = useState<Record<string, string>>({});

  // State untuk Multi-step & Amaran
  const [currentStep, setCurrentStep] = useState(0);
  const [errorMsg, setErrorMsg] = useState("");
  const [submitStatusText, setSubmitStatusText] = useState("");

  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const gasUrl = process.env.NEXT_PUBLIC_GAS_URL;

        const resSurvey = await fetch(`${gasUrl}?action=getSurveys`, { cache: "no-store" });
        const surveysData = await resSurvey.json();
        const currentSurvey = surveysData.find((s: any) => s.Survey_ID === surveyId);
        setSurvey(currentSurvey);

        const resQ = await fetch(gasUrl!, {
          method: "POST",
          body: JSON.stringify({ action: "getQuestionsAdmin", Survey_ID: surveyId }),
        });
        const qData = await resQ.json();
        const sortedQ = qData.sort((a: any, b: any) => Number(a.Order_No) - Number(b.Order_No));
        setQuestions(sortedQ);
      } catch (err) {
        console.error("Gagal memuatkan kajian:", err);
      } finally {
        setIsLoading(false);
      }
    };
    fetchData();
  }, [surveyId]);

  // Helper: Dapatkan senarai program bagi soalan jenis program_list
  const getProgramList = (qId: string): ProgramItem[] => {
    const list = answers[qId];
    return Array.isArray(list) && list.length > 0 ? list : [createEmptyProgram()];
  };

  // Kumpulkan soalan mengikut Section_Name
  const groupedSections: Record<string, any[]> = questions.reduce((acc, q) => {
    const sec = q.Section_Name || "Bahagian Umum";
    if (!acc[sec]) acc[sec] = [];
    acc[sec].push(q);
    return acc;
  }, {} as Record<string, any[]>);

  const sectionNames = Object.keys(groupedSections);
  const totalSteps = sectionNames.length;
  const currentSectionName = sectionNames[currentStep];
  const currentQuestions = groupedSections[currentSectionName] || [];

  // Semak sama ada satu-satu soalan sudah dijawab
  const isQuestionAnswered = (q: any) => {
    const val = answers[q.Question_ID];
    if (q.Question_Type === "checkbox") {
      if (!Array.isArray(val) || val.length === 0) return false;
      if (val.includes("Lain-lain") && !(otherTexts[q.Question_ID] || "").trim()) return false;
      return true;
    } else if (q.Question_Type === "multi_text") {
      const labels = q.Options ? q.Options.split(",").map((s: string) => s.trim()).filter(Boolean) : [];
      if (!val || typeof val !== "object") return false;
      return labels.every((lbl: string) => val[lbl] && String(val[lbl]).trim() !== "");
    } else if (q.Question_Type === "program_list") {
      if (!Array.isArray(val) || val.length === 0) return false;
      return val.every(
        (item: ProgramItem) =>
          item.nama.trim() !== "" &&
          item.tarikhMula.trim() !== "" &&
          item.tarikhTamat.trim() !== "" &&
          item.lokasi.trim() !== "" &&
          item.file !== null
      );
    } else if (q.Question_Type === "ya_tidak_sebab") {
      if (!val) return false;
      if (val === "Tidak" && !(otherTexts[q.Question_ID] || "").trim()) return false;
      return true;  
    } else {
      if (!val || String(val).trim() === "") return false;
      if (val === "Lain-lain" && !(otherTexts[q.Question_ID] || "").trim()) return false;
      return true;
    }
  };

  // Kira Progress Bar ikut JUMLAH SOALAN DIJAWAB
  const answeredCount = questions.filter((q) => isQuestionAnswered(q)).length;
  const progressPercent = questions.length > 0 ? Math.round((answeredCount / questions.length) * 100) : 0;

  // Handle jawapan Radio, Skala & Text
  const handleInputChange = (qId: string, value: string) => {
    setErrorMsg("");
    setAnswers((prev) => ({ ...prev, [qId]: value }));
  };

  // Handle jawapan Multi-Text
  const handleMultiTextChange = (qId: string, label: string, value: string) => {
    setErrorMsg("");
    setAnswers((prev) => ({
      ...prev,
      [qId]: {
        ...(typeof prev[qId] === "object" && !Array.isArray(prev[qId]) ? prev[qId] : {}),
        [label]: value,
      },
    }));
  };

  // Handle jawapan Checkbox
  const handleCheckboxChange = (qId: string, option: string, checked: boolean) => {
    setErrorMsg("");
    setAnswers((prev) => {
      const currentArr = Array.isArray(prev[qId]) ? prev[qId] : [];
      if (checked) {
        return { ...prev, [qId]: [...currentArr, option] };
      } else {
        return { ...prev, [qId]: currentArr.filter((item: string) => item !== option) };
      }
    });
  };

  // Handle kemas kini medan Program (nama, tarikh, lokasi)
  const handleProgramFieldChange = (
    qId: string,
    index: number,
    field: "nama" | "tarikhMula" | "tarikhTamat" | "lokasi",
    value: string
  ) => {
    setErrorMsg("");
    setAnswers((prev) => {
      const currentList: ProgramItem[] =
        Array.isArray(prev[qId]) && prev[qId].length > 0 ? [...prev[qId]] : [createEmptyProgram()];
      currentList[index] = { ...currentList[index], [field]: value };
      return { ...prev, [qId]: currentList };
    });
  };

  // Handle muat naik fail untuk Program (maks 10MB)
  const handleProgramFileChange = (qId: string, index: number, file: File | null) => {
    setErrorMsg("");
    if (file && file.size > 10 * 1024 * 1024) {
      setErrorMsg("Saiz fail melebihi had maksimum 10MB. Sila pilih fail yang lebih kecil.");
      return;
    }
    setAnswers((prev) => {
      const currentList: ProgramItem[] =
        Array.isArray(prev[qId]) && prev[qId].length > 0 ? [...prev[qId]] : [createEmptyProgram()];
      currentList[index] = {
        ...currentList[index],
        file: file,
        fileName: file ? file.name : "",
      };
      return { ...prev, [qId]: currentList };
    });
  };

  // Tambah kad Program baru
  const handleAddProgram = (qId: string) => {
    setErrorMsg("");
    setAnswers((prev) => {
      const currentList: ProgramItem[] =
        Array.isArray(prev[qId]) && prev[qId].length > 0 ? [...prev[qId]] : [createEmptyProgram()];
      return { ...prev, [qId]: [...currentList, createEmptyProgram()] };
    });
  };

  // Padam kad Program
  const handleRemoveProgram = (qId: string, index: number) => {
    setErrorMsg("");
    setAnswers((prev) => {
      const currentList: ProgramItem[] =
        Array.isArray(prev[qId]) && prev[qId].length > 0 ? [...prev[qId]] : [createEmptyProgram()];
      if (currentList.length <= 1) return prev;
      return { ...prev, [qId]: currentList.filter((_, i) => i !== index) };
    });
  };

  // Tukar fail ke Base64 untuk dihantar ke GAS
  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => {
        const result = reader.result as string;
        const base64 = result.split(",")[1];
        resolve(base64);
      };
      reader.onerror = (error) => reject(error);
    });
  };

  // Semak semua soalan dalam bahagian semasa
  const validateCurrentSection = () => {
    for (const q of currentQuestions) {
      if (!isQuestionAnswered(q)) {
        if (q.Question_Type === "program_list") {
          setErrorMsg(
            `Sila lengkapkan semua maklumat (Nama, Tarikh, Lokasi & Fail Kertas Cadangan) bagi Soalan ${q.Order_No}.`
          );
        } else {
          setErrorMsg(`Sila lengkapkan Soalan ${q.Order_No} sebelum meneruskan.`);
        }
        return false;
      }
    }
    setErrorMsg("");
    return true;
  };

  const handleNext = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    if (!validateCurrentSection()) return;

    if (currentStep < totalSteps - 1) {
      setCurrentStep((prev) => prev + 1);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handlePrev = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    setErrorMsg("");
    if (currentStep > 0) {
      setCurrentStep((prev) => prev - 1);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  // Hantar semua jawapan + muat naik fail ke Google Drive
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateCurrentSection()) return;

    setIsSubmitting(true);
    setSubmitStatusText("Menyediakan penghantaran...");

    try {
      const gasUrl = process.env.NEXT_PUBLIC_GAS_URL;
      const responseId = `R${Date.now().toString().slice(-6)}`;
      const finalAnswers: Record<string, string> = {};

      for (const q of questions) {
        const val = answers[q.Question_ID];
        const otherVal = otherTexts[q.Question_ID];
        const colKey = `Q${q.Order_No}`;

        if (q.Question_Type === "program_list" && Array.isArray(val)) {
          const formattedPrograms: string[] = [];

          for (let i = 0; i < val.length; i++) {
            const prog: ProgramItem = val[i];
            let fileUrl = "-";

            if (prog.file) {
              setSubmitStatusText(`Memuat naik fail Program ${i + 1} daripada ${val.length}...`);
              const base64Data = await fileToBase64(prog.file);
              const uploadRes = await fetch(gasUrl!, {
                method: "POST",
                body: JSON.stringify({
                  action: "uploadFile",
                  fileName: `${surveyId}_${responseId}_P${i + 1}_${prog.file.name}`,
                  mimeType: prog.file.type || "application/pdf",
                  fileData: base64Data,
                }),
              });
              const uploadJson = await uploadRes.json();
              if (uploadJson.status === "success") {
                fileUrl = uploadJson.url;
              } else {
                throw new Error(`Gagal memuat naik fail: ${prog.file.name}`);
              }
            }

            formattedPrograms.push(
              `Program ${i + 1}: ${prog.nama} | Tarikh: ${prog.tarikhMula} hingga ${prog.tarikhTamat} | Lokasi: ${prog.lokasi} | Kertas Cadangan: ${fileUrl}`
            );
          }

          finalAnswers[colKey] = formattedPrograms.join("\n");
        } else if (q.Question_Type === "multi_text" && val && typeof val === "object") {
          const labels = q.Options ? q.Options.split(",").map((s: string) => s.trim()).filter(Boolean) : [];
          finalAnswers[colKey] = labels.map((lbl: string) => `${lbl}: ${val[lbl] || ""}`).join(" | ");
        } else if (Array.isArray(val)) {
          const mapped = val.map((v) => (v === "Lain-lain" && otherVal ? `Lain-lain: ${otherVal}` : v));
          finalAnswers[colKey] = mapped.join(", ");
        } else if (q.Question_Type === "ya_tidak_sebab" && val === "Tidak" && otherVal) {
          finalAnswers[colKey] = `Tidak (Sebab: ${otherVal})`;  
        } else if (val === "Lain-lain" && otherVal) {
          finalAnswers[colKey] = `Lain-lain: ${otherVal}`;
        } else {
          finalAnswers[colKey] = val || "";
        }
      }

      setSubmitStatusText("Merekodkan jawapan...");
      const res = await fetch(gasUrl!, {
        method: "POST",
        body: JSON.stringify({
          action: "submitResponse",
          Response_ID: responseId,
          Survey_ID: surveyId,
          answers: finalAnswers,
        }),
      });

      const result = await res.json();
      if (result.status === "success") {
        setIsSubmitted(true);
      } else {
        alert("Gagal menghantar jawapan. Sila cuba lagi.");
      }
    } catch (err: any) {
      alert(err?.message || "Ralat sistem semasa menghantar jawapan.");
    } finally {
      setIsSubmitting(false);
      setSubmitStatusText("");
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center font-sans text-slate-500">
        Memuatkan borang kaji selidik...
      </div>
    );
  }

  if (isSubmitted) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 font-sans">
        <div className="bg-white p-10 rounded-2xl shadow-md border border-slate-200 max-w-lg w-full text-center">
          <div className="text-5xl mb-4">✅</div>
          <h2 className="text-2xl font-extrabold text-slate-800 mb-2">Terima Kasih!</h2>
          <p className="text-slate-600 mb-8">Maklum balas dan dokumen anda telah berjaya direkodkan.</p>
          <Link href="/" className="inline-block bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 px-6 rounded-lg transition">
            Kembali ke Laman Utama
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 py-8 px-4 font-sans">
      <div className="max-w-3xl mx-auto space-y-6">
        
        {/* Kad Tajuk Kajian */}
        <div className="bg-white p-6 md:p-8 rounded-2xl shadow-sm border border-slate-200 border-t-4 border-t-blue-600">
          <h1 className="text-2xl md:text-3xl font-extrabold text-slate-800 uppercase">
            {survey?.Title || "Borang Kaji Selidik"}
          </h1>
          <p className="text-slate-600 mt-2 text-sm md:text-base whitespace-pre-line leading-relaxed">
            {survey?.Description}
          </p>

          {/* PROGRESS BAR */}
          {questions.length > 0 && (
            <div className="mt-6 pt-4 border-t border-slate-100">
              <div className="flex justify-between items-center text-xs md:text-sm font-bold text-slate-600 mb-2">
                <span>
                  Bahagian {currentStep + 1} daripada {totalSteps} ({answeredCount}/{questions.length} soalan dijawab)
                </span>
                <span className="text-blue-600">{progressPercent}% Siap</span>
              </div>
              <div className="w-full bg-slate-200 rounded-full h-3 overflow-hidden">
                <div
                  className="bg-blue-600 h-3 rounded-full transition-all duration-300 ease-out"
                  style={{ width: `${progressPercent}%` }}
                ></div>
              </div>
            </div>
          )}
        </div>

        {/* Borang Soalan */}
        <form onSubmit={handleSubmit}>
          <div className="bg-white p-6 md:p-8 rounded-2xl shadow-sm border border-slate-200 space-y-6">
            <h2 className="text-xl font-bold text-slate-800 pb-3 border-b border-slate-200">
              {currentSectionName}
            </h2>

            {currentQuestions.map((q) => {
              const optionsList = q.Options ? q.Options.split(",").map((opt: string) => opt.trim()).filter(Boolean) : [];
              const hasOther = String(q.Has_Other_Option).toUpperCase() === "TRUE";
              const isOtherSelected =
                q.Question_Type === "radio" || q.Question_Type === "dropdown"
                  ? answers[q.Question_ID] === "Lain-lain"
                  : Array.isArray(answers[q.Question_ID]) && answers[q.Question_ID].includes("Lain-lain");

              return (
                <div key={q.Question_ID} className="bg-slate-50 p-5 rounded-xl border border-slate-200">
                  <label className="block font-bold text-slate-800 mb-3 text-sm md:text-base">
                    {q.Order_No}. {q.Question_Text} <span className="text-red-500">*</span>
                  </label>

                  {/* Jenis: TEXT */}
                  {q.Question_Type === "text" && (
                    <input
                      type="text"
                      className="w-full border border-slate-300 rounded-lg p-3 bg-white focus:ring-2 focus:ring-blue-500 outline-none"
                      placeholder="Taip jawapan anda di sini..."
                      value={answers[q.Question_ID] || ""}
                      onChange={(e) => handleInputChange(q.Question_ID, e.target.value)}
                    />
                  )}

                  {/* Jenis: DROPDOWN */}
                  {q.Question_Type === "dropdown" && (
                    <select
                      className="w-full border border-slate-300 rounded-lg p-3 bg-white text-sm md:text-base focus:ring-2 focus:ring-blue-500 outline-none"
                      value={answers[q.Question_ID] || ""}
                      onChange={(e) => handleInputChange(q.Question_ID, e.target.value)}
                    >
                      <option value="">-- Sila Pilih --</option>
                      {optionsList.map((opt: string, idx: number) => (
                        <option key={idx} value={opt}>
                          {opt}
                        </option>
                      ))}
                      {hasOther && <option value="Lain-lain">Lain-lain</option>}
                    </select>
                  )}

                  {/* Jenis: YA / TIDAK (WAJIB SEBAB JIKA TIDAK) */}
                  {q.Question_Type === "ya_tidak_sebab" && (
                    <div className="space-y-3">
                      <div className="space-y-2.5">
                        {["Ya", "Tidak"].map((opt) => (
                          <label
                            key={opt}
                            className="flex items-center space-x-3 cursor-pointer text-slate-700 hover:text-slate-900"
                          >
                            <input
                              type="radio"
                              name={q.Question_ID}
                              value={opt}
                              checked={answers[q.Question_ID] === opt}
                              onChange={(e) => handleInputChange(q.Question_ID, e.target.value)}
                              className="w-4 h-4 text-blue-600 focus:ring-blue-500"
                            />
                            <span className="text-sm md:text-base">{opt}</span>
                          </label>
                        ))}
                      </div>

                      {answers[q.Question_ID] === "Tidak" && (
                        <div className="pt-1">
                          <label className="block text-xs font-bold text-slate-700 mb-1">
                            Sila nyatakan sebab <span className="text-red-500">*</span>
                          </label>
                          <textarea
                            rows={2}
                            className="w-full border border-blue-300 rounded-lg p-2.5 bg-white text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                            placeholder="Nyatakan sebab anda di sini..."
                            value={otherTexts[q.Question_ID] || ""}
                            onChange={(e) => {
                              setErrorMsg("");
                              setOtherTexts((prev) => ({ ...prev, [q.Question_ID]: e.target.value }));
                            }}
                          />
                        </div>
                      )}
                    </div>
                  )}
                  
                  {/* Jenis: PROGRAM_LIST (Boleh Tambah Banyak Program + Upload Fail) */}
                  {q.Question_Type === "program_list" && (
                    <div className="space-y-4">
                      {getProgramList(q.Question_ID).map((prog, idx) => (
                        <div
                          key={idx}
                          className="bg-white p-5 rounded-xl border border-slate-300 shadow-sm space-y-4"
                        >
                          <div className="flex justify-between items-center border-b border-slate-100 pb-2">
                            <span className="text-sm font-extrabold text-blue-700 uppercase tracking-wide">
                              Program / Aktiviti #{idx + 1}
                            </span>
                            {getProgramList(q.Question_ID).length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleRemoveProgram(q.Question_ID, idx)}
                                className="text-xs font-bold text-red-600 hover:text-red-800 bg-red-50 px-2.5 py-1 rounded-md transition"
                              >
                                Padam
                              </button>
                            )}
                          </div>

                          <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">
                              Nama Program / Aktiviti <span className="text-red-500">*</span>
                            </label>
                            <input
                              type="text"
                              className="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                              placeholder="Contoh: Bengkel Pemantapan Modul Bailif"
                              value={prog.nama}
                              onChange={(e) => handleProgramFieldChange(q.Question_ID, idx, "nama", e.target.value)}
                            />
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                              <label className="block text-xs font-bold text-slate-700 mb-1">
                                Tarikh Mula Pelaksanaan <span className="text-red-500">*</span>
                              </label>
                              <input
                                type="date"
                                className="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                                value={prog.tarikhMula}
                                onChange={(e) => handleProgramFieldChange(q.Question_ID, idx, "tarikhMula", e.target.value)}
                              />
                            </div>

                            <div>
                              <label className="block text-xs font-bold text-slate-700 mb-1">
                                Tarikh Tamat Pelaksanaan <span className="text-red-500">*</span>
                              </label>
                              <input
                                type="date"
                                min={prog.tarikhMula || undefined}
                                className="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                                value={prog.tarikhTamat}
                                onChange={(e) => handleProgramFieldChange(q.Question_ID, idx, "tarikhTamat", e.target.value)}
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">
                              Cadangan Tempat / Lokasi <span className="text-red-500">*</span>
                            </label>
                            <input
                              type="text"
                              className="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                              placeholder="Contoh: Putrajaya / Dalam Talian"
                              value={prog.lokasi}
                              onChange={(e) => handleProgramFieldChange(q.Question_ID, idx, "lokasi", e.target.value)}
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">
                              Kertas Cadangan Pelaksanaan (PDF / Word, Maks 10MB) <span className="text-red-500">*</span>
                            </label>
                            <input
                              type="file"
                              accept=".pdf,.doc,.docx"
                              onChange={(e) =>
                                handleProgramFileChange(q.Question_ID, idx, e.target.files?.[0] || null)
                              }
                              className="block w-full text-sm text-slate-600 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 border border-slate-300 rounded-lg p-1.5 cursor-pointer"
                            />
                            {prog.fileName && (
                              <p className="text-xs text-green-700 font-semibold mt-1.5">
                                📎 Fail dipilih: {prog.fileName}
                              </p>
                            )}
                          </div>
                        </div>
                      ))}

                      <button
                        type="button"
                        onClick={() => handleAddProgram(q.Question_ID)}
                        className="w-full py-2.5 px-4 border-2 border-dashed border-blue-400 text-blue-700 hover:bg-blue-50 font-bold text-sm rounded-xl transition flex items-center justify-center gap-2"
                      >
                        + Tambah Program / Aktiviti Lain
                      </button>
                    </div>
                  )}

                  {/* Jenis: SKALA MELINTANG */}
                  {q.Question_Type === "skala" && (
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 pt-1">
                      {optionsList.map((opt: string, idx: number) => {
                        const isSelected = answers[q.Question_ID] === opt;
                        return (
                          <label
                            key={idx}
                            className={`flex flex-col items-center justify-center p-3 rounded-lg border cursor-pointer text-center transition select-none ${
                              isSelected
                                ? "bg-blue-600 border-blue-600 text-white font-bold shadow-sm"
                                : "bg-white border-slate-300 text-slate-700 hover:bg-blue-50 hover:border-blue-300"
                            }`}
                          >
                            <input
                              type="radio"
                              name={q.Question_ID}
                              value={opt}
                              checked={isSelected}
                              onChange={(e) => handleInputChange(q.Question_ID, e.target.value)}
                              className="sr-only"
                            />
                            <span className="text-sm md:text-base">{opt}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}

                  {/* Jenis: MULTI_TEXT */}
                  {q.Question_Type === "multi_text" && (
                    <div className="space-y-3 pt-1">
                      {optionsList.map((label: string, idx: number) => (
                        <div key={idx} className="flex flex-col sm:flex-row sm:items-center gap-2">
                          <span className="text-sm font-semibold text-slate-700 sm:w-36 shrink-0">
                            {label}:
                          </span>
                          <input
                            type="text"
                            className="w-full border border-slate-300 rounded-lg p-2.5 bg-white text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                            placeholder={`Nyatakan ${label.toLowerCase()}...`}
                            value={answers[q.Question_ID]?.[label] || ""}
                            onChange={(e) => handleMultiTextChange(q.Question_ID, label, e.target.value)}
                          />
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Jenis: RADIO */}
                  {q.Question_Type === "radio" && (
                    <div className="space-y-2.5">
                      {optionsList.map((opt: string, idx: number) => (
                        <label key={idx} className="flex items-center space-x-3 cursor-pointer text-slate-700 hover:text-slate-900">
                          <input
                            type="radio"
                            name={q.Question_ID}
                            value={opt}
                            checked={answers[q.Question_ID] === opt}
                            onChange={(e) => handleInputChange(q.Question_ID, e.target.value)}
                            className="w-4 h-4 text-blue-600 focus:ring-blue-500"
                          />
                          <span className="text-sm md:text-base">{opt}</span>
                        </label>
                      ))}
                      {hasOther && (
                        <label className="flex items-center space-x-3 cursor-pointer text-slate-700">
                          <input
                            type="radio"
                            name={q.Question_ID}
                            value="Lain-lain"
                            checked={answers[q.Question_ID] === "Lain-lain"}
                            onChange={(e) => handleInputChange(q.Question_ID, e.target.value)}
                            className="w-4 h-4 text-blue-600 focus:ring-blue-500"
                          />
                          <span className="text-sm md:text-base">Lain-lain</span>
                        </label>
                      )}
                    </div>
                  )}

                  {/* Jenis: CHECKBOX */}
                  {q.Question_Type === "checkbox" && (
                    <div className="space-y-2.5">
                      {optionsList.map((opt: string, idx: number) => (
                        <label key={idx} className="flex items-center space-x-3 cursor-pointer text-slate-700 hover:text-slate-900">
                          <input
                            type="checkbox"
                            value={opt}
                            checked={Array.isArray(answers[q.Question_ID]) && answers[q.Question_ID].includes(opt)}
                            onChange={(e) => handleCheckboxChange(q.Question_ID, opt, e.target.checked)}
                            className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
                          />
                          <span className="text-sm md:text-base">{opt}</span>
                        </label>
                      ))}
                      {hasOther && (
                        <label className="flex items-center space-x-3 cursor-pointer text-slate-700">
                          <input
                            type="checkbox"
                            value="Lain-lain"
                            checked={Array.isArray(answers[q.Question_ID]) && answers[q.Question_ID].includes("Lain-lain")}
                            onChange={(e) => handleCheckboxChange(q.Question_ID, "Lain-lain", e.target.checked)}
                            className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
                          />
                          <span className="text-sm md:text-base">Lain-lain</span>
                        </label>
                      )}
                    </div>
                  )}

                  {/* Kotak Teks Automatik jika pilih 'Lain-lain' */}
                  {isOtherSelected && (
                    <input
                      type="text"
                      className="mt-3 w-full border border-blue-300 rounded-lg p-2.5 bg-white text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                      placeholder="Sila nyatakan..."
                      value={otherTexts[q.Question_ID] || ""}
                      onChange={(e) => {
                        setErrorMsg("");
                        setOtherTexts((prev) => ({ ...prev, [q.Question_ID]: e.target.value }));
                      }}
                    />
                  )}
                </div>
              );
            })}

            {/* Mesej Amaran */}
            {errorMsg && (
              <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm font-semibold">
                ⚠️ {errorMsg}
              </div>
            )}

            {/* Butang Navigasi */}
            <div className="flex justify-between items-center pt-6 border-t border-slate-200">
              {currentStep > 0 ? (
                <button
                  key="btn-prev"
                  type="button"
                  onClick={handlePrev}
                  disabled={isSubmitting}
                  className="px-6 py-2.5 bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold rounded-lg transition"
                >
                  &larr; Kembali
                </button>
              ) : (
                <div></div>
              )}

              {currentStep < totalSteps - 1 ? (
                <button
                  key="btn-next"
                  type="button"
                  onClick={handleNext}
                  className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg shadow transition"
                >
                  Seterusnya &rarr;
                </button>
              ) : (
                <button
                  key="btn-submit"
                  type="submit"
                  disabled={isSubmitting}
                  className={`px-8 py-2.5 text-white font-bold rounded-lg shadow-md transition ${
                    isSubmitting ? "bg-green-400" : "bg-green-600 hover:bg-green-700"
                  }`}
                >
                  {isSubmitting ? submitStatusText || "Menghantar..." : "Hantar Jawapan ✓"}
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}