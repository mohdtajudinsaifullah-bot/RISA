"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

export default function AdminDashboard() {
  const router = useRouter();
  const [admin, setAdmin] = useState<any>(null);

  // State untuk data Live
  const [surveys, setSurveys] = useState<any[]>([]);
  const [responses, setResponses] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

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

      // 1. Dapatkan Senarai Kajian
      const resSurvey = await fetch(`${gasUrl}?action=getSurveys`, { cache: "no-store" });
      let surveysData = await resSurvey.json();
      if (user.role !== "Master") {
        surveysData = surveysData.filter((s: any) => s.Survey_ID === user.assignedSurveyId);
      }
      setSurveys(surveysData);

      // 2. Dapatkan Senarai Responden
      const resResp = await fetch(gasUrl!, {
        method: "POST",
        body: JSON.stringify({
          action: "getResponsesAdmin",
          Survey_ID: user.role !== "Master" ? user.assignedSurveyId : "",
        }),
      });
      const responsesData = await resResp.json();
      setResponses(Array.isArray(responsesData) ? responsesData : []);
    } catch (err) {
      console.error("Gagal menarik data statistik", err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("adminUser");
    router.push("/admin");
  };

  // Helper: Cari tajuk kajian berdasarkan Survey_ID
  const getSurveyTitle = (surveyId: string) => {
    const found = surveys.find((s: any) => s.Survey_ID === surveyId);
    return found ? found.Title : surveyId;
  };

  // Helper: Format tarikh & masa supaya kemas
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

  // Ambil 8 maklum balas paling terkini
  const recentResponses = [...responses].reverse().slice(0, 8);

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
            <Link
              href="/admin/tetapan"
              className="block w-full text-left py-3 px-4 hover:bg-slate-800 rounded-lg text-slate-300 hover:text-white transition"
            >
              ⚙️ Tetapan Portal
            </Link>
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

      {/* Ruangan Kandungan Utama (Main Content) */}
      <main className="flex-grow p-6 md:p-10 overflow-y-auto">
        <header className="mb-8">
          <h1 className="text-3xl font-extrabold text-slate-800">Selamat Datang, {admin.username}!</h1>
          <p className="text-gray-600 mt-1 text-base">
            Pusat kawalan utama Research Intelligence & Survey Analytics (RISA).
          </p>
        </header>

        {/* Kad Statistik Live */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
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

        {/* Bahagian Bawah: 2 Kolum Korporat */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          
          {/* Kolum Kiri (2/3): Maklum Balas Terkini */}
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

          {/* Kolum Kanan (1/3): Ringkasan Mengikut Kajian */}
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