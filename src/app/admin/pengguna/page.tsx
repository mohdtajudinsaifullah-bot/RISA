"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

export default function PengurusanPengguna() {
  const router = useRouter();
  const [admin, setAdmin] = useState<any>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [surveys, setSurveys] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const [formData, setFormData] = useState({
    Admin_ID: "",
    Username: "",
    Password_Hash: "",
    Role: "Kajian",
    Assigned_Survey_IDs: [] as string[],
  });

  useEffect(() => {
    const session = localStorage.getItem("adminUser");
    if (!session) {
      router.push("/admin");
    } else {
      const parsed = JSON.parse(session);
      if (parsed.role !== "Master") {
        router.push("/admin/dashboard");
        return;
      }
      setAdmin(parsed);
      fetchAllData();
    }
  }, [router]);

  const fetchAllData = async () => {
    try {
      setIsLoading(true);
      const gasUrl = process.env.NEXT_PUBLIC_GAS_URL;

      const [resUsers, resSurveys] = await Promise.all([
        fetch(gasUrl!, {
          method: "POST",
          body: JSON.stringify({ action: "getUsersAdmin" }),
        }),
        fetch(`${gasUrl}?action=getSurveys`, { cache: "no-store" }),
      ]);

      const usersData = await resUsers.json();
      const surveysData = await resSurveys.json();

      setUsers(Array.isArray(usersData) ? usersData : []);
      setSurveys(Array.isArray(surveysData) ? surveysData : []);
    } catch (err) {
      console.error("Gagal memuatkan data pengguna:", err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("adminUser");
    router.push("/admin");
  };

  const openCreateModal = () => {
    const nextNum = users.length + 1;
    const autoId = `A${String(nextNum).padStart(3, "0")}`;
    setFormData({
      Admin_ID: autoId,
      Username: "",
      Password_Hash: "",
      Role: "Kajian",
      Assigned_Survey_IDs: [],
    });
    setIsEditing(false);
    setShowPassword(false);
    setIsModalOpen(true);
  };

  const openEditModal = (u: any) => {
    const assignedArr = u.Assigned_Survey_ID
      ? String(u.Assigned_Survey_ID)
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
      : [];
    setFormData({
      Admin_ID: u.Admin_ID,
      Username: u.Username,
      Password_Hash: u.Password_Hash,
      Role: u.Role || "Kajian",
      Assigned_Survey_IDs: assignedArr,
    });
    setIsEditing(true);
    setShowPassword(false);
    setIsModalOpen(true);
  };

  const toggleSurveyAccess = (surveyId: string) => {
    setFormData((prev) => {
      const exists = prev.Assigned_Survey_IDs.includes(surveyId);
      return {
        ...prev,
        Assigned_Survey_IDs: exists
          ? prev.Assigned_Survey_IDs.filter((id) => id !== surveyId)
          : [...prev.Assigned_Survey_IDs, surveyId],
      };
    });
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (formData.Role === "Kajian" && formData.Assigned_Survey_IDs.length === 0) {
      alert("Sila pilih sekurang-kurangnya satu kajian untuk pengguna peranan 'Kajian'.");
      return;
    }

    setIsSaving(true);
    try {
      const gasUrl = process.env.NEXT_PUBLIC_GAS_URL;
      const payload = {
        action: isEditing ? "updateUser" : "createUser",
        Admin_ID: formData.Admin_ID,
        Username: formData.Username.trim(),
        Password_Hash: formData.Password_Hash.trim(),
        Role: formData.Role,
        Assigned_Survey_ID:
          formData.Role === "Master" ? "" : formData.Assigned_Survey_IDs.join(", "),
      };

      const res = await fetch(gasUrl!, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      const result = await res.json();
      if (result.status === "success") {
        setIsModalOpen(false);
        fetchAllData();
      } else {
        alert(result.message || "Gagal menyimpan maklumat pengguna.");
      }
    } catch (err) {
      alert("Ralat sistem semasa menyimpan pengguna.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (u: any) => {
    if (u.Username === admin?.username) {
      alert("Anda tidak boleh memadam akaun anda sendiri.");
      return;
    }
    const ok = window.confirm(`Adakah anda pasti mahu memadam pengguna "${u.Username}"?`);
    if (!ok) return;

    try {
      const gasUrl = process.env.NEXT_PUBLIC_GAS_URL;
      const res = await fetch(gasUrl!, {
        method: "POST",
        body: JSON.stringify({ action: "deleteUser", Admin_ID: u.Admin_ID }),
      });
      const result = await res.json();
      if (result.status === "success") fetchAllData();
    } catch (err) {
      alert("Gagal memadam pengguna.");
    }
  };

  const getSurveyTitle = (id: string) => {
    const found = surveys.find((s) => s.Survey_ID === id);
    return found ? `${found.Survey_ID} - ${found.Title}` : id;
  };

  if (!admin) {
    return <div className="min-h-screen flex items-center justify-center">Memuatkan...</div>;
  }

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col md:flex-row font-sans">
      {/* Sidebar */}
      <aside className="w-full md:w-72 bg-slate-900 text-white flex flex-col shadow-xl z-10">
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
          <Link href="/admin/laporan" className="block w-full text-left py-3 px-4 hover:bg-slate-800 rounded-lg text-slate-300 transition">
            📈 Laporan & Analisis
          </Link>
          <Link href="/admin/pengguna" className="block w-full text-left py-3 px-4 bg-blue-600 rounded-lg font-semibold shadow transition text-white">
            👥 Pengurusan Pengguna
          </Link>
          <Link href="/admin/tetapan" className="block w-full text-left py-3 px-4 hover:bg-slate-800 rounded-lg text-slate-300 transition">
            ⚙️ Tetapan Portal
          </Link>
        </nav>
        <div className="p-4 border-t border-slate-800 text-xs text-slate-400">
          <p className="mb-2 truncate">Log masuk: <strong className="text-white">{admin.username}</strong></p>
          <button
            onClick={handleLogout}
            className="w-full py-2 bg-red-600/20 hover:bg-red-600 text-red-300 hover:text-white rounded-lg font-semibold transition"
          >
            Log Keluar
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-grow p-6 md:p-10 overflow-y-auto">
        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-extrabold text-slate-800">Pengurusan Pengguna</h1>
            <p className="text-slate-500 mt-1 text-sm">
              Urus akaun pentadbir, kata laluan, dan kebenaran akses kajian.
            </p>
          </div>
          <button
            onClick={openCreateModal}
            className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-2.5 px-6 rounded-lg shadow transition"
          >
            + Tambah Pengguna
          </button>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs uppercase tracking-wider">
                  <th className="p-4 font-bold">ID</th>
                  <th className="p-4 font-bold">Username / Emel</th>
                  <th className="p-4 font-bold">Peranan</th>
                  <th className="p-4 font-bold">Akses Kajian</th>
                  <th className="p-4 font-bold text-right">Tindakan</th>
                </tr>
              </thead>
              <tbody>
                {isLoading ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-slate-500">
                      Memuatkan senarai pengguna...
                    </td>
                  </tr>
                ) : users.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-slate-500">
                      Tiada pengguna direkodkan.
                    </td>
                  </tr>
                ) : (
                  users.map((u) => {
                    const assignedList = u.Assigned_Survey_ID
                      ? String(u.Assigned_Survey_ID)
                          .split(",")
                          .map((s) => s.trim())
                          .filter(Boolean)
                      : [];
                    return (
                      <tr key={u.Admin_ID} className="border-b border-slate-100 hover:bg-slate-50">
                        <td className="p-4 font-bold text-slate-700 text-sm">{u.Admin_ID}</td>
                        <td className="p-4 text-sm font-semibold text-slate-800">{u.Username}</td>
                        <td className="p-4">
                          <span
                            className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                              u.Role === "Master"
                                ? "bg-purple-100 text-purple-700"
                                : "bg-blue-100 text-blue-700"
                            }`}
                          >
                            {u.Role}
                          </span>
                        </td>
                        <td className="p-4 text-xs text-slate-600">
                          {u.Role === "Master" ? (
                            <span className="text-emerald-700 font-semibold">Semua Kajian (Akses Penuh)</span>
                          ) : assignedList.length > 0 ? (
                            <div className="flex flex-wrap gap-1.5">
                              {assignedList.map((sid) => (
                                <span
                                  key={sid}
                                  title={getSurveyTitle(sid)}
                                  className="bg-slate-100 border border-slate-300 text-slate-700 px-2 py-0.5 rounded font-semibold"
                                >
                                  {sid}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-slate-400 italic">Tiada kajian ditetapkan</span>
                          )}
                        </td>
                        <td className="p-4 text-right space-x-2 whitespace-nowrap">
                          <button
                            onClick={() => openEditModal(u)}
                            className="text-amber-600 hover:bg-amber-50 px-3 py-1 rounded font-semibold text-xs border border-amber-200 transition"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => handleDelete(u)}
                            className="text-red-600 hover:bg-red-50 px-3 py-1 rounded font-semibold text-xs border border-red-200 transition"
                          >
                            Padam
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* MODAL TAMBAH / EDIT PENGGUNA */}
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 p-4">
            <div className="bg-white p-8 rounded-2xl shadow-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto">
              <h2 className="text-2xl font-bold mb-6 text-slate-800">
                {isEditing ? "Edit Pengguna" : "Tambah Pengguna Baru"}
              </h2>
              <form onSubmit={handleSubmitForm} className="space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-bold text-slate-700 mb-1">ID Pentadbir</label>
                    <input
                      type="text"
                      required
                      disabled={isEditing}
                      className="w-full border border-slate-300 rounded-lg p-2.5 text-sm bg-slate-50"
                      value={formData.Admin_ID}
                      onChange={(e) => setFormData({ ...formData, Admin_ID: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-slate-700 mb-1">Peranan (Role)</label>
                    <select
                      className="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                      value={formData.Role}
                      onChange={(e) => setFormData({ ...formData, Role: e.target.value })}
                    >
                      <option value="Kajian">Kajian (Akses Kajian Terpilih)</option>
                      <option value="Master">Master (Akses Penuh Sistem)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-1">Username / Emel Log Masuk</label>
                  <input
                    type="text"
                    required
                    placeholder="Contoh: ahmad@esyariah.gov.my atau ahmad"
                    className="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                    value={formData.Username}
                    onChange={(e) => setFormData({ ...formData, Username: e.target.value })}
                  />
                </div>

                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-1">Kata Laluan</label>
                  <div className="relative">
                    <input
                      type={showPassword ? "text" : "password"}
                      required
                      placeholder="Masukkan kata laluan..."
                      className="w-full border border-slate-300 rounded-lg p-2.5 pr-16 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                      value={formData.Password_Hash}
                      onChange={(e) => setFormData({ ...formData, Password_Hash: e.target.value })}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-2.5 text-xs font-bold text-blue-600 hover:underline"
                    >
                      {showPassword ? "Sembunyi" : "Tunjuk"}
                    </button>
                  </div>
                </div>

                {formData.Role === "Kajian" && (
                  <div className="bg-blue-50 p-4 rounded-xl border border-blue-100">
                    <label className="block text-sm font-bold text-slate-800 mb-1">
                      Pilih Kajian Yang Boleh Diakses
                    </label>
                    <p className="text-xs text-slate-500 mb-3">
                      Anda boleh menanda lebih daripada satu kajian.
                    </p>
                    <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                      {surveys.map((s) => {
                        const checked = formData.Assigned_Survey_IDs.includes(s.Survey_ID);
                        return (
                          <label
                            key={s.Survey_ID}
                            className={`flex items-start space-x-3 p-2.5 rounded-lg border cursor-pointer transition ${
                              checked
                                ? "bg-white border-blue-400 shadow-sm"
                                : "bg-white/60 border-slate-200 hover:bg-white"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleSurveyAccess(s.Survey_ID)}
                              className="mt-0.5 w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
                            />
                            <div className="text-xs">
                              <span className="font-bold text-blue-700">{s.Survey_ID}</span>
                              <p className="text-slate-700 font-medium">{s.Title}</p>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="flex justify-end space-x-3 pt-4 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-lg font-semibold text-sm transition"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className={`px-5 py-2 text-white rounded-lg font-semibold text-sm transition ${
                      isSaving ? "bg-blue-400" : "bg-blue-600 hover:bg-blue-700"
                    }`}
                  >
                    {isSaving ? "Menyimpan..." : "Simpan Pengguna"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}