"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";

const CHART_COLORS = [
  "#2563eb", // Biru
  "#10b981", // Hijau
  "#f59e0b", // Kuning/Oren
  "#8b5cf6", // Ungu
  "#ef4444", // Merah
  "#06b6d4", // Cyan
  "#ec4899", // Pink
  "#64748b", // Kelabu
];

const getAllowedSurveyIds = (user: any): string[] => {
  if (!user?.assignedSurveyId) return [];
  return String(user.assignedSurveyId)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
};

export default function AdminDashboard() {
  const router = useRouter();
  const [admin, setAdmin] = useState<any>(null);

  // State data Live
  const [surveys, setSurveys] = useState<any[]>([]);
  const [responses, setResponses] = useState<any[]>([]);
  const [selectedSurveyId, setSelectedSurveyId] = useState<string>("");
  const [questions, setQuestions] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingCharts, setIsLoadingCharts] = useState(false);

  useEffect(() => {
    const session = localStorage.getItem("adminUser");
    if (!session) {
      router.push("/admin");
    } else {
      const user = JSON.parse(session);
      setAdmin(user);
      fetchDashboardStats(user);
    }
  }, [router]);

  const fetchDashboardStats = async (user: any) => {
    try {
      const gasUrl = process.env.NEXT_PUBLIC_GAS_URL;
      const allowedIds = getAllowedSurveyIds(user);

      // 1. Dapatkan Senarai Kajian
      const resSurvey = await fetch(`${gasUrl}?action=getSurveys`, { cache: "no-store" });
      let surveysData = await resSurvey.json();
      if (user.role !== "Master") {
        surveysData = surveysData.filter((s: any) => allowedIds.includes(s.Survey_ID));
      }
      setSurveys(surveysData);

      // 2. Dapatkan Senarai Responden (sokong multi-survey)
      const resResp = await fetch(gasUrl!, {
        method: "POST",
        body: JSON.stringify({
          action: "getResponsesAdmin",
          Survey_ID: "",
        }),
      });
      let responsesData = await resResp.json();
      if (!Array.isArray(responsesData)) responsesData = [];
      if (user.role !== "Master") {
        responsesData = responsesData.filter((r: any) => allowedIds.includes(r.Survey_ID));
      }
      setResponses(responsesData);

      // Pilih kajian pertama secara automatik untuk paparan carta
      if (surveysData.length > 0) {
        setSelectedSurveyId(surveysData[0].Survey_ID);
      }
    } catch (err) {
      console.error("Gagal menarik data statistik", err);
    } finally {
      setIsLoading(false);
    }
  };

  // Tarik senarai soalan apabila kajian dipilih untuk jana carta
  useEffect(() => {
    if (!selectedSurveyId) return;
    const fetchQuestions = async () => {
      setIsLoadingCharts(true);
      try {
        const gasUrl = process.env.NEXT_PUBLIC_GAS_URL;
        const resQ = await fetch(gasUrl!, {
          method: "POST",
          body: JSON.stringify({ action: "getQuestionsAdmin", Survey_ID: selectedSurveyId }),
        });
        const qData = await resQ.json();
        const sortedQ = Array.isArray(qData)
          ? qData.sort((a: any, b: any) => Number(a.Order_No) - Number(b.Order_No))
          : [];
        setQuestions(sortedQ);
      } catch (err) {
        console.error("Gagal memuatkan soalan untuk carta", err);
      } finally {
        setIsLoadingCharts(false);
      }
    };
    fetchQuestions();
  }, [selectedSurveyId]);

  const handleLogout = () => {
    localStorage.removeItem("adminUser");
    router.push("/admin");
  };

  const getSurveyTitle = (surveyId: string) => {
    const found = surveys.find((s: any) => s.Survey_ID === surveyId);
    return found ? found.Title : surveyId;
  };

  const formatDateTime = (ts: string) => {
    if (!ts) return "-";
    const d = new Date(ts);
    if (isNaN(d.getTime())) return ts;
    return d.toLocaleString("ms-MY", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  // Tapis jawapan mengikut kajian yang dipilih
  const selectedResponses = responses.filter((r: any) => r.Survey_ID === selectedSurveyId);

  // 1. Data Graf Trend Harian
  const trendMap: Record<string, number> = {};
  selectedResponses.forEach((r: any) => {
    if (!r.Timestamp) return;
    const d = new Date(r.Timestamp);
    const label = isNaN(d.getTime())
      ? String(r.Timestamp).split(" ")[0]
      : d.toLocaleDateString("ms-MY", { day: "2-digit", month: "short" });
    trendMap[label] = (trendMap[label] || 0) + 1;
  });
  const trendData = Object.entries(trendMap).map(([tarikh, jumlah]) => ({ tarikh, jumlah }));

  // 2. Fungsi kira data carta bagi setiap soalan (radio, checkbox, skala, dropdown, ya_tidak_sebab)
  const getQuestionChartData = (q: any) => {
    const colKey = `Q${q.Order_No}`;
    const counts: Record<string, number> = {};

    selectedResponses.forEach((r: any) => {
      const rawVal = r[colKey];
      if (!rawVal) return;

      if (q.Question_Type === "checkbox") {
        String(rawVal)
          .split(",")
          .map((v) => v.trim())
          .filter(Boolean)
          .forEach((item) => {
            const cleanItem = item.startsWith("Lain-lain:") ? "Lain-lain" : item;
            counts[cleanItem] = (counts[cleanItem] || 0) + 1;
          });
      } else if (q.Question_Type === "ya_tidak_sebab") {
        const strVal = String(rawVal).trim();
        const cleanVal = strVal.startsWith("Tidak") ? "Tidak" : strVal;
        counts[cleanVal] = (counts[cleanVal] || 0) + 1;
      } else {
        const strVal = String(rawVal).trim();
        const cleanVal = strVal.startsWith("Lain-lain:") ? "Lain-lain" : strVal;
        counts[cleanVal] = (counts[cleanVal] || 0) + 1;
      }
    });

    return Object.entries(counts).map(([name, value]) => ({ name, value }));
  };

  // Ambil semua soalan objektif/skala/dropdown/ya_tidak_sebab untuk dipaparkan sebagai carta
  const chartableQuestions = questions.filter((q: any) =>
    ["radio", "checkbox", "skala", "dropdown", "ya_tidak_sebab"].includes(q.Question_Type)
  );

  const recentResponses = [...responses].slice(0, 8);

  if (!admin) {
    return (
      <div className="min-h-screen flex items-center justify-center font-sans text-gray-500">
        Memuatkan...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col md:flex-row font-sans">
      {/* Menu Tepi (Sidebar) */}
      <aside className="w-full md:w-72 bg-slate-900 text-white flex flex-col shadow-xl z-10 shrink-0">
        <div className="p-6 text-center border-b border-slate-700">
          <h2 className="text-2xl font-bold tracking-wider text-blue-400">RISA</h2>
          <p className="text-xs text-slate-400 mt-1 uppercase tracking-widest">Kajian E-Syariah</p>
        </div>

        <nav className="flex-grow p-4 space-y-2 mt-4">
          <Link
            href="/admin/dashboard"
            className="block py-3 px-4 bg-blue-600 rounded-lg font-semibold shadow transition"
          >
            📊 Utama (Dashboard)
          </Link>
          <Link
            href="/admin/pengurusan"
            className="block w-full text-left py-3 px-4 hover:bg-slate-800 rounded-lg text-slate-300 hover:text-white transition"
          >
            📝 Pengurusan Kajian
          </Link>
          <Link
            href="/admin/laporan"
            className="block w-full text-left py-3 px-4 hover:bg-slate-800 rounded-lg text-slate-300 hover:text-white transition"
          >
            📈 Laporan & Analisis
          </Link>
          {admin.role === "Master" && (
            <>
              <Link
                href="/admin/pengguna"
                className="block w-full text-left py-3 px-4 hover:bg-slate-800 rounded-lg text-slate-300 hover:text-white transition"
              >
                👥 Pengurusan Pengguna
              </Link>
              <Link
                href="/admin/tetapan"
                className="block w-full text-left py-3 px-4 hover:bg-slate-800 rounded-lg text-slate-300 hover:text-white transition"
              >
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
            <div className="mt-1">
              <span className="inline-block px-2 py-0.5 bg-slate-800 text-xs rounded-full text-blue-300">
                {admin.role}
              </span>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="w-full bg-red-600 hover:bg-red-700 text-white font-bold py-2.5 px-4 rounded-lg transition shadow-lg"
          >
            Log Keluar
          </button>
        </div>
      </aside>

      {/* Ruangan Kandungan Utama */}
      <main className="flex-grow p-6 md:p-10 overflow-y-auto space-y-8">
        <header>
          <h1 className="text-3xl font-extrabold text-slate-800">Selamat Datang, {admin.username}!</h1>
          <p className="text-gray-600 mt-1 text-base">
            Pusat kawalan utama Research Intelligence & Survey Analytics (RISA).
          </p>
        </header>

        {/* Kad Statistik Live */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 border-l-4 border-l-blue-500">
            <h3 className="text-gray-500 text-xs font-bold uppercase tracking-wider mb-2">Jumlah Kajian</h3>
            <p className="text-4xl font-extrabold text-slate-800">
              {isLoading ? "..." : surveys.length}
            </p>
          </div>
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 border-l-4 border-l-green-500">
            <h3 className="text-gray-500 text-xs font-bold uppercase tracking-wider mb-2">Jumlah Responden</h3>
            <p className="text-4xl font-extrabold text-slate-800">
              {isLoading ? "..." : responses.length}
            </p>
          </div>
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 border-l-4 border-l-purple-500 flex flex-col justify-center">
            <h3 className="text-gray-500 text-xs font-bold uppercase tracking-wider mb-2">Status Sistem</h3>
            <div className="flex items-center">
              <span className="w-3 h-3 rounded-full bg-green-500 mr-2 animate-pulse"></span>
              <p className="text-2xl font-bold text-green-600">Beroperasi</p>
            </div>
          </div>
        </div>

        {/* BAHAGIAN ANALITIK VISUAL (GRAF & CARTA) */}
        <section className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl shadow-sm border border-slate-200">
            <div>
              <h2 className="text-xl font-extrabold text-slate-800">Analitik Visual & Carta Jawapan</h2>
              <p className="text-xs text-slate-500">
                Pecahan data responden secara automatik mengikut soalan
              </p>
            </div>
            {surveys.length > 0 && (
              <select
                value={selectedSurveyId}
                onChange={(e) => setSelectedSurveyId(e.target.value)}
                className="border border-slate-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-slate-700 bg-slate-50 focus:ring-2 focus:ring-blue-500 outline-none max-w-md"
              >
                {surveys.map((s: any) => (
                  <option key={s.Survey_ID} value={s.Survey_ID}>
                    {s.Survey_ID} - {s.Title}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Graf Trend Penyertaan Harian */}
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
            <h3 className="text-base font-bold text-slate-800 mb-1">Trend Penyertaan Responden</h3>
            <p className="text-xs text-slate-500 mb-5">Bilangan borang diterima mengikut tarikh</p>
            {trendData.length === 0 ? (
              <div className="py-10 text-center text-slate-400 text-sm">Tiada data untuk dipaparkan.</div>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={trendData} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="colorJumlah" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#2563eb" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#2563eb" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="tarikh" tick={{ fontSize: 12, fill: "#64748b" }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "#64748b" }} />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="jumlah"
                      name="Responden"
                      stroke="#2563eb"
                      strokeWidth={3}
                      fillOpacity={1}
                      fill="url(#colorJumlah)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Grid Carta Pai & Carta Bar bagi Setiap Soalan */}
          {isLoadingCharts ? (
            <div className="bg-white p-10 rounded-2xl text-center text-slate-400 text-sm border border-slate-200">
              Menjana carta jawapan...
            </div>
          ) : chartableQuestions.length > 0 && selectedResponses.length > 0 ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {chartableQuestions.map((q: any) => {
                const data = getQuestionChartData(q);
                if (data.length === 0) return null;

                // Guna Carta Pai jika pilihan <= 4 & bukan skala/dropdown; selebihnya guna Carta Bar
                const usePieChart =
                  data.length <= 4 &&
                  q.Question_Type !== "skala" &&
                  q.Question_Type !== "dropdown";

                return (
                  <div
                    key={q.Question_ID}
                    className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col"
                  >
                    <div className="mb-4">
                      <span className="inline-block px-2 py-0.5 bg-blue-50 text-blue-700 text-[11px] font-bold rounded mb-1">
                        Soalan {q.Order_No} • {usePieChart ? "Carta Pai" : "Carta Bar"}
                      </span>
                      <h4 className="text-sm font-bold text-slate-800 leading-snug">
                        {q.Question_Text}
                      </h4>
                    </div>

                    <div className="h-64 w-full mt-auto">
                      <ResponsiveContainer width="100%" height="100%">
                        {usePieChart ? (
                          <PieChart>
                            <Pie
                              data={data}
                              dataKey="value"
                              nameKey="name"
                              cx="50%"
                              cy="50%"
                              outerRadius={80}
                              label={({ percent }: any) => `${Math.round((percent || 0) * 100)}%`}
                            >
                              {data.map((_, index) => (
                                <Cell
                                  key={`cell-${index}`}
                                  fill={CHART_COLORS[index % CHART_COLORS.length]}
                                />
                              ))}
                            </Pie>
                            <Tooltip />
                            <Legend wrapperStyle={{ fontSize: "12px" }} />
                          </PieChart>
                        ) : (
                          <BarChart data={data} margin={{ top: 10, right: 15, left: -15, bottom: 5 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                            <XAxis
                              dataKey="name"
                              tick={{ fontSize: 11, fill: "#475569" }}
                              interval={0}
                              angle={data.length > 4 ? -25 : 0}
                              textAnchor={data.length > 4 ? "end" : "middle"}
                              height={data.length > 4 ? 70 : 30}
                            />
                            <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#64748b" }} />
                            <Tooltip />
                            <Bar dataKey="value" name="Jumlah" radius={[6, 6, 0, 0]}>
                              {data.map((_, index) => (
                                <Cell
                                  key={`bar-${index}`}
                                  fill={CHART_COLORS[index % CHART_COLORS.length]}
                                />
                              ))}
                            </Bar>
                          </BarChart>
                        )}
                      </ResponsiveContainer>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : null}
        </section>

        {/* Bahagian Bawah: Maklum Balas Terkini & Ringkasan Kajian */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
            <div className="flex justify-between items-center mb-5 pb-3 border-b border-slate-100">
              <div>
                <h2 className="text-lg font-bold text-slate-800">Maklum Balas Terkini</h2>
                <p className="text-xs text-slate-500">Rekod penyertaan responden secara langsung</p>
              </div>
              <Link
                href="/admin/laporan"
                className="text-xs font-semibold text-blue-600 hover:text-blue-800 bg-blue-50 px-3 py-1.5 rounded-lg transition"
              >
                Lihat Semua &rarr;
              </Link>
            </div>

            {isLoading ? (
              <div className="py-12 text-center text-slate-400 text-sm">Memuatkan rekod terkini...</div>
            ) : recentResponses.length === 0 ? (
              <div className="py-12 text-center text-slate-400 text-sm border-2 border-dashed border-slate-200 rounded-xl bg-slate-50">
                Belum ada maklum balas direkodkan buat masa ini.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs uppercase text-slate-500 bg-slate-50">
                      <th className="py-3 px-4 font-bold rounded-tl-lg">ID Respon</th>
                      <th className="py-3 px-4 font-bold">Tajuk Kajian</th>
                      <th className="py-3 px-4 font-bold">Tarikh & Masa</th>
                      <th className="py-3 px-4 font-bold text-right rounded-tr-lg">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {recentResponses.map((r: any, idx: number) => (
                      <tr key={idx} className="hover:bg-slate-50 transition">
                        <td className="py-3 px-4 font-mono text-xs font-bold text-slate-700">
                          {r.Response_ID || "-"}
                        </td>
                        <td className="py-3 px-4 font-medium text-slate-800 max-w-xs truncate">
                          {getSurveyTitle(r.Survey_ID)}
                        </td>
                        <td className="py-3 px-4 text-slate-500 text-xs whitespace-nowrap">
                          {formatDateTime(r.Timestamp)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-green-100 text-green-700">
                            Direkodkan
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col">
            <div className="mb-5 pb-3 border-b border-slate-100">
              <h2 className="text-lg font-bold text-slate-800">Ringkasan Kajian</h2>
              <p className="text-xs text-slate-500">Jumlah responden mengikut kajian</p>
            </div>

            {isLoading ? (
              <div className="py-12 text-center text-slate-400 text-sm">Memuatkan kajian...</div>
            ) : surveys.length === 0 ? (
              <div className="py-12 text-center text-slate-400 text-sm border-2 border-dashed border-slate-200 rounded-xl bg-slate-50">
                Tiada kajian aktif.
              </div>
            ) : (
              <div className="space-y-3 flex-grow">
                {surveys.map((s: any) => {
                  const count = responses.filter((r: any) => r.Survey_ID === s.Survey_ID).length;
                  return (
                    <div
                      key={s.Survey_ID}
                      className="p-4 rounded-xl border border-slate-200 bg-slate-50 hover:border-blue-300 transition flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-blue-600 uppercase tracking-wider">
                          {s.Survey_ID}
                        </p>
                        <h4 className="text-sm font-bold text-slate-800 truncate" title={s.Title}>
                          {s.Title}
                        </h4>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="inline-block px-3 py-1 bg-white border border-slate-200 rounded-lg text-sm font-extrabold text-slate-800 shadow-sm">
                          {count}
                        </span>
                        <p className="text-[10px] text-slate-400 mt-0.5 uppercase font-semibold">Respon</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="mt-6 pt-4 border-t border-slate-100">
              <Link
                href="/admin/pengurusan"
                className="block w-full text-center bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold py-2.5 rounded-xl transition"
              >
                + Urus / Tambah Kajian
              </Link>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}