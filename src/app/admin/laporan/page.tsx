"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

const getAllowedSurveyIds = (user: any): string[] => {
  if (!user?.assignedSurveyId) return [];
  return String(user.assignedSurveyId)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
};

export default function LaporanAnalisis() {
  const router = useRouter();
  const [admin, setAdmin] = useState<any>(null);
  const [surveys, setSurveys] = useState<any[]>([]);
  const [questions, setQuestions] = useState<any[]>([]);
  const [responses, setResponses] = useState<any[]>([]);
  const [selectedSurvey, setSelectedSurvey] = useState<string>("");
  const [isLoading, setIsLoading] = useState(true);

  // Semak sesi login
  useEffect(() => {
    const session = localStorage.getItem("adminUser");
    if (!session) {
      router.push("/admin");
    } else {
      const user = JSON.parse(session);
      setAdmin(user);
      fetchSurveys(user);
    }
  }, [router]);

  // Tarik senarai kajian untuk dropdown filter (sokong multi-survey)
  const fetchSurveys = async (user: any) => {
    try {
      const gasUrl = process.env.NEXT_PUBLIC_GAS_URL;
      const res = await fetch(`${gasUrl}?action=getSurveys`, { cache: "no-store" });
      let data = await res.json();

      if (user.role !== "Master") {
        const allowedIds = getAllowedSurveyIds(user);
        data = data.filter((s: any) => allowedIds.includes(s.Survey_ID));
      }

      setSurveys(data);

      if (data.length > 0) {
        setSelectedSurvey(data[0].Survey_ID);
      } else {
        setIsLoading(false);
      }
    } catch (err) {
      console.error("Gagal tarik senarai kajian", err);
      setIsLoading(false);
    }
  };

  // Tarik SOALAN & JAWAPAN berdasarkan Survey_ID yang dipilih
  useEffect(() => {
    if (!selectedSurvey) return;
    const fetchReportData = async () => {
      try {
        setIsLoading(true);
        const gasUrl = process.env.NEXT_PUBLIC_GAS_URL;

        const [resQuestions, resResponses] = await Promise.all([
          fetch(gasUrl!, {
            method: "POST",
            body: JSON.stringify({ action: "getQuestionsAdmin", Survey_ID: selectedSurvey }),
          }),
          fetch(gasUrl!, {
            method: "POST",
            body: JSON.stringify({ action: "getResponsesAdmin", Survey_ID: selectedSurvey }),
          }),
        ]);

        const qData = await resQuestions.json();
        const rData = await resResponses.json();

        const sortedQ = Array.isArray(qData)
          ? qData.sort((a: any, b: any) => Number(a.Order_No) - Number(b.Order_No))
          : [];

        setQuestions(sortedQ);
        setResponses(Array.isArray(rData) ? rData : []);
      } catch (err) {
        console.error("Gagal tarik data laporan", err);
      } finally {
        setIsLoading(false);
      }
    };
    fetchReportData();
  }, [selectedSurvey]);

  const handleLogout = () => {
    localStorage.removeItem("adminUser");
    router.push("/admin");
  };

  const currentSurveyObj = surveys.find((s) => s.Survey_ID === selectedSurvey);

  // --- FUNGSI EKSPORT KE EXCEL (.xlsx) ---
  const handleExportExcel = () => {
    if (responses.length === 0) return;

    const headers = [
      "Tarikh/Masa",
      "ID Respon",
      ...questions.map((q) => `${q.Order_No}. ${q.Question_Text}`),
    ];

    const rows = responses.map((r) => [
      r.Timestamp || "-",
      r.Response_ID || "-",
      ...questions.map((q) => r[`Q${q.Order_No}`] || "-"),
    ]);

    const worksheet = XLSX.utils.aoa_to_sheet([headers, ...rows]);

    // Tetapkan lebar lajur supaya nampak kemas bila buka dalam Excel
    worksheet["!cols"] = [
      { wch: 20 }, // Tarikh/Masa
      { wch: 14 }, // ID Respon
      ...questions.map(() => ({ wch: 32 })),
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Laporan Responden");

    const fileName = `Laporan_${selectedSurvey}_${new Date().toISOString().slice(0, 10)}.xlsx`;
    XLSX.writeFile(workbook, fileName);
  };

  // --- FUNGSI EKSPORT KE PDF (.pdf) ---
  const handleExportPDF = () => {
    if (responses.length === 0) return;

    const doc = new jsPDF({
      orientation: "landscape",
      unit: "mm",
      format: "a4",
    });

    const title = currentSurveyObj
      ? `${currentSurveyObj.Survey_ID} - ${currentSurveyObj.Title}`
      : selectedSurvey;
    const generatedDate = new Date().toLocaleString("ms-MY", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

    // Tajuk Korporat PDF
    doc.setFontSize(14);
    doc.setTextColor(30, 41, 59);
    doc.text("RISA - LAPORAN & ANALISIS MAKLUM BALAS", 14, 15);

    doc.setFontSize(10);
    doc.setTextColor(71, 85, 105);
    doc.text(`Kajian: ${title}`, 14, 22);
    doc.text(`Tarikh Dijana: ${generatedDate}   |   Jumlah Responden: ${responses.length}`, 14, 28);

    const head = [
      [
        "Tarikh/Masa",
        "ID Respon",
        ...questions.map((q) => `${q.Order_No}. ${q.Question_Text}`),
      ],
    ];

    const body = responses.map((r) => [
      r.Timestamp || "-",
      r.Response_ID || "-",
      ...questions.map((q) => r[`Q${q.Order_No}`] || "-"),
    ]);

    autoTable(doc, {
      startY: 33,
      head,
      body,
      theme: "grid",
      styles: {
        fontSize: 7.5,
        cellPadding: 2.5,
        overflow: "linebreak",
        valign: "top",
      },
      headStyles: {
        fillColor: [37, 99, 235], // Biru korporat
        textColor: [255, 255, 255],
        fontStyle: "bold",
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252],
      },
      didDrawPage: (data) => {
        const pageCount = doc.getNumberOfPages();
        doc.setFontSize(8);
        doc.setTextColor(148, 163, 184);
        doc.text(
          `Muka surat ${data.pageNumber} daripada ${pageCount}`,
          doc.internal.pageSize.getWidth() - 45,
          doc.internal.pageSize.getHeight() - 8
        );
      },
    });

    const fileName = `Laporan_${selectedSurvey}_${new Date().toISOString().slice(0, 10)}.pdf`;
    doc.save(fileName);
  };

  if (!admin) return <div className="min-h-screen flex items-center justify-center">Memuatkan...</div>;

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col md:flex-row font-sans">
      {/* Sidebar */}
      <aside className="w-full md:w-72 bg-slate-900 text-white flex flex-col shadow-xl z-10 shrink-0 hidden md:flex">
        <div className="p-6 text-center border-b border-slate-700">
          <h2 className="text-2xl font-bold tracking-wider text-blue-400">RISA</h2>
          <p className="text-xs text-slate-400 mt-1 uppercase tracking-widest">Kajian E-Syariah</p>
        </div>
        <nav className="flex-grow p-4 space-y-2 mt-4">
          <Link href="/admin/dashboard" className="block w-full text-left py-3 px-4 hover:bg-slate-800 rounded-lg text-slate-300 transition">
            📊 Utama (Dashboard)
          </Link>
          <Link href="/admin/pengurusan" className="block w-full text-left py-3 px-4 hover:bg-slate-800 rounded-lg text-slate-300 transition">
            📝 Pengurusan Kajian
          </Link>
          <Link href="/admin/laporan" className="block w-full text-left py-3 px-4 bg-blue-600 rounded-lg font-semibold shadow transition text-white">
            📈 Laporan & Analisis
          </Link>
          {admin.role === "Master" && (
            <>
              <Link href="/admin/pengguna" className="block w-full text-left py-3 px-4 hover:bg-slate-800 rounded-lg text-slate-300 transition">
                👥 Pengurusan Pengguna
              </Link>
              <Link href="/admin/tetapan" className="block w-full text-left py-3 px-4 hover:bg-slate-800 rounded-lg text-slate-300 transition">
                ⚙️ Tetapan Portal
              </Link>
            </>
          )}
        </nav>
        <div className="p-6 border-t border-slate-700 bg-slate-950">
          <div className="mb-4 text-sm text-slate-400">
            Log masuk sebagai:
            <br />
            <span className="font-bold text-white uppercase text-sm tracking-wide break-all">
              {admin.username}
            </span>
          </div>
          <button onClick={handleLogout} className="w-full bg-red-600 hover:bg-red-700 text-white font-bold py-2.5 px-4 rounded-lg transition shadow-lg">
            Log Keluar
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-grow p-6 md:p-10 overflow-y-auto relative">
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-8 gap-4">
          <div>
            <h1 className="text-3xl font-extrabold text-slate-800">Laporan & Analisis</h1>
            <p className="text-gray-600 mt-1 text-base">Semak, pantau dan eksport maklum balas responden.</p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3 w-full lg:w-auto">
            {/* Dropdown Filter Kajian */}
            <div className="bg-white p-3 rounded-xl shadow-sm border border-slate-200">
              <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                Pilih Kajian:
              </label>
              <select
                className="w-full sm:w-72 bg-transparent font-semibold text-sm text-slate-800 focus:outline-none"
                value={selectedSurvey}
                onChange={(e) => setSelectedSurvey(e.target.value)}
              >
                {surveys.map((s) => (
                  <option key={s.Survey_ID} value={s.Survey_ID}>
                    {s.Survey_ID} - {s.Title}
                  </option>
                ))}
              </select>
            </div>

            {/* Butang Eksport Excel & PDF */}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleExportExcel}
                disabled={isLoading || responses.length === 0}
                className="flex-1 sm:flex-none bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-bold text-sm px-4 py-3 rounded-xl shadow-sm transition flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <span>📊</span> Excel
              </button>
              <button
                type="button"
                onClick={handleExportPDF}
                disabled={isLoading || responses.length === 0}
                className="flex-1 sm:flex-none bg-red-600 hover:bg-red-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-bold text-sm px-4 py-3 rounded-xl shadow-sm transition flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <span>📄</span> PDF
              </button>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs uppercase tracking-wider align-top">
                  <th className="p-4 font-bold whitespace-nowrap">Tarikh/Masa</th>
                  <th className="p-4 font-bold whitespace-nowrap">ID Respon</th>
                  {questions.map((q) => (
                    <th
                      key={q.Question_ID}
                      className="p-4 font-bold text-blue-700 min-w-[200px] max-w-xs whitespace-normal leading-snug normal-case"
                    >
                      {q.Order_No}. {q.Question_Text}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {isLoading ? (
                  <tr>
                    <td colSpan={questions.length + 2} className="p-8 text-center text-gray-500">
                      Menarik data jawapan...
                    </td>
                  </tr>
                ) : responses.length === 0 ? (
                  <tr>
                    <td colSpan={questions.length + 2} className="p-8 text-center text-gray-500">
                      Tiada responden direkodkan untuk kajian ini.
                    </td>
                  </tr>
                ) : (
                  responses.map((r, index) => (
                    <tr key={index} className="border-b border-slate-100 hover:bg-slate-50 align-top">
                      <td className="p-4 text-xs text-slate-600 font-medium whitespace-nowrap">
                        {r.Timestamp}
                      </td>
                      <td className="p-4 text-xs font-bold text-slate-500 whitespace-nowrap">
                        {r.Response_ID}
                      </td>
                      {questions.map((q) => {
                        const colKey = `Q${q.Order_No}`;
                        return (
                          <td
                            key={q.Question_ID}
                            className="p-4 text-sm text-slate-800 min-w-[200px] max-w-md whitespace-pre-line break-words"
                          >
                            {r[colKey] || "-"}
                          </td>
                        );
                      })}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
}