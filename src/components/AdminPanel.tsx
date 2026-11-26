import React, { useState, useEffect, useCallback } from 'react';
import { databases, DATABASE_ID, COLLECTIONS, ID, Query } from '../appwrite';
import { UserProfile, UserRole, ActionLog, TeamConfig, ComplianceConfig, QuarterConfig, WeeksConfig, CompanySettings } from '../types';
import { useAppConfig, CompanyConfig, DEFAULT_CONFIG } from '../context/AppConfig';
import { RISK_ITEMS } from '../types';

interface Props {
  isDemo?: boolean;
}

const addLog = (action: string, details: string) =>
  databases.createDocument(DATABASE_ID, COLLECTIONS.LOGS, ID.unique(), {
    timestamp: new Date().toISOString(),
    userId: 'admin',
    action,
    details,
  }).catch(() => { /* non-fatal */ });

const ROLE_LABELS: Record<UserRole, string> = {
  [UserRole.ADMIN]: 'Administrador',
  [UserRole.MANAGER]: 'Gerente',
  [UserRole.SUPERVISOR]: 'Supervisor',
  [UserRole.OPERATOR]: 'Operador',
  [UserRole.ANALYST]: 'Analista',
  [UserRole.TECHNICIAN]: 'Técnico',
  [UserRole.VIEWER]: 'Solo Lectura',
  [UserRole.SUPPORT_ROLE]: 'Soporte',
};

const TEAM_ICONS = [
  'fa-gears','fa-screwdriver-wrench','fa-toolbox','fa-circle-check',
  'fa-truck','fa-headset','fa-flask','fa-bolt-lightning','fa-fire-flame-curved',
  'fa-chart-line','fa-code','fa-building','fa-people-group','fa-leaf',
];

export const AdminPanel: React.FC<Props> = ({ isDemo }) => {
  const { config, saveConfig } = useAppConfig();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [whitelist, setWhitelist] = useState<any[]>([]);
  const [logs, setLogs] = useState<ActionLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'users' | 'config' | 'logs'>('users');

  // Config editor state - deep copy to avoid mutating config directly
  const [editConfig, setEditConfig] = useState<CompanySettings>(({ ...config, teams: config.teams.map(t => ({ ...t, subteams: [...t.subteams] })) }));
  const [isSavingConfig, setIsSavingConfig] = useState(false);
  const [newTeamName, setNewTeamName] = useState('');
  const [newSubteamInputs, setNewSubteamInputs] = useState<Record<string, string>>({});

  useEffect(() => {
    setEditConfig({ ...config, teams: config.teams.map(t => ({ ...t, subteams: [...t.subteams] })) });
  }, [config]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [usersRes, whitelistRes, logsRes] = await Promise.all([
        databases.listDocuments(DATABASE_ID, COLLECTIONS.USERS, [Query.limit(200)]),
        databases.listDocuments(DATABASE_ID, COLLECTIONS.WHITELIST, [Query.limit(200)]),
        databases.listDocuments(DATABASE_ID, COLLECTIONS.LOGS, [Query.orderDesc('$createdAt'), Query.limit(100)]),
      ]);

      setUsers(usersRes.documents.map(d => ({
        uid: d.$id,
        email: d.email,
        displayName: d.displayName,
        role: d.role as UserRole,
        createdAt: d.createdAt || d.$createdAt,
        rosterId: d.rosterId,
      })));

      setWhitelist(whitelistRes.documents.map(d => ({
        $id: d.$id,
        email: d.email,
        pass: d.pass,
        role: d.role,
      })));

      setLogs(logsRes.documents.map(d => ({
        id: d.$id,
        userId: d.userId,
        userEmail: d.userEmail,
        action: d.action,
        details: d.details,
        timestamp: d.timestamp || d.$createdAt,
      } as ActionLog)));
    } catch (error) {
      console.error('Error loading admin data:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isDemo) loadData();
    else setLoading(false);
  }, [isDemo, loadData]);

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUserEmail || !newUserPass) return;
    setIsAdding(true);
    try {
      await databases.createDocument(DATABASE_ID, COLLECTIONS.WHITELIST, ID.unique(), {
        email: newUserEmail.toLowerCase(),
        pass: newUserPass,
        role: newUserRole,
      });
      await addLog('USER_ADD', `Agregado usuario ${newUserEmail} con rol ${newUserRole}`);
      setNewUserEmail('');
      setNewUserPass('');
      alert('Usuario agregado correctamente a la lista blanca.');
      await loadData();
    } catch (error) {
      console.error('Error adding user:', error);
      alert('Error al agregar usuario.');
    } finally {
      setIsAdding(false);
    }
  };

  const handleUpdateWhitelistPass = async (entry: any, newPass: string) => {
    try {
      await databases.updateDocument(DATABASE_ID, COLLECTIONS.WHITELIST, entry.$id, { pass: newPass });
      await addLog('WHITELIST_PASS_UPDATE', `Actualizada clave de ${entry.email}`);
    } catch (error) {
      console.error('Error updating password:', error);
    }
  };

  const handleUpdateWhitelistRole = async (entry: any, newRole: UserRole) => {
    try {
      await databases.updateDocument(DATABASE_ID, COLLECTIONS.WHITELIST, entry.$id, { role: newRole });
      await addLog('WHITELIST_UPDATE', `Actualizado rol de ${entry.email} a ${newRole}`);
      await loadData();
    } catch (error) {
      console.error('Error updating role:', error);
    }
  };

  const handleDeleteWhitelist = async (entry: any) => {
    if (!window.confirm(`¿Está seguro de eliminar a ${entry.email} de la lista blanca?`)) return;
    try {
      await databases.deleteDocument(DATABASE_ID, COLLECTIONS.WHITELIST, entry.$id);
      await addLog('WHITELIST_DELETE', `Eliminado ${entry.email} de la lista blanca`);
      await loadData();
    } catch (error) {
      console.error('Error deleting whitelist entry:', error);
    }
  };

  const handleRoleChange = async (userId: string, newRole: UserRole) => {
    try {
      await databases.updateDocument(DATABASE_ID, COLLECTIONS.USERS, userId, { role: newRole });
      await addLog('ROLE_CHANGE', `Cambiado rol de usuario ${userId} a ${newRole}`);
      await loadData();
    } catch (error) {
      console.error('Error changing role:', error);
    }
  };

  const handleDeleteUser = async (userId: string) => {
    if (!window.confirm('¿Está seguro de eliminar este usuario?')) return;
    try {
      await databases.deleteDocument(DATABASE_ID, COLLECTIONS.USERS, userId);
      await addLog('USER_DELETE', `Eliminado usuario ${userId}`);
      await loadData();
    } catch (error) {
      console.error('Error deleting user:', error);
    }
  };

  const addTeam = () => {
    if (!newTeamName.trim()) return;
    const team: TeamConfig = { id: crypto.randomUUID(), name: newTeamName.trim(), icon: 'fa-folder', subteams: [] };
    setEditConfig(c => ({ ...c, teams: [...c.teams, team] }));
    setNewTeamName('');
  };

  const removeTeam = (id: string) =>
    setEditConfig(c => ({ ...c, teams: c.teams.filter(t => t.id !== id) }));

  const updateTeam = (id: string, patch: Partial<TeamConfig>) =>
    setEditConfig(c => ({ ...c, teams: c.teams.map(t => t.id === id ? { ...t, ...patch } : t) }));

  const addSubteam = (teamId: string) => {
    const val = (newSubteamInputs[teamId] || '').trim();
    if (!val) return;
    updateTeam(teamId, { subteams: [...(editConfig.teams.find(t => t.id === teamId)?.subteams || []), val] });
    setNewSubteamInputs(p => ({ ...p, [teamId]: '' }));
  };

  const removeSubteam = (teamId: string, sub: string) => {
    const team = editConfig.teams.find(t => t.id === teamId);
    if (!team) return;
    updateTeam(teamId, { subteams: team.subteams.filter(s => s !== sub) });
  };

  const handleSaveConfig = async () => {
    setIsSavingConfig(true);
    try {
      await saveConfig(editConfig);
      alert('Configuración guardada exitosamente.');
    } catch {
      alert('Error al guardar la configuración.');
    } finally {
      setIsSavingConfig(false);
    }
  };

  if (loading) return <div className="p-10 text-center">Cargando panel de administración...</div>;

  if (isDemo) {
    return (
      <div className="bg-amber-50 border border-amber-200 p-10 rounded-3xl text-center">
        <i className="fa-solid fa-flask text-4xl text-amber-500 mb-4"></i>
        <h2 className="text-xl font-black text-amber-800 uppercase">Modo Demo Activo</h2>
        <p className="text-sm text-amber-700 mt-2 max-w-md mx-auto">
          En el modo demo, la base de datos está desactivada. Las funciones de administración real no están disponibles.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      {/* Tab nav */}
      <div className="flex gap-2 border-b border-slate-200 pb-0">
        {(['users','config','logs'] as const).map(tab => (
          <button key={tab} onClick={() => setActiveTab(tab)}
            className={`px-5 py-3 text-[10px] font-black uppercase tracking-widest rounded-t-lg transition ${activeTab === tab ? 'bg-white border border-b-white border-slate-200 text-blue-600 -mb-px' : 'text-slate-400 hover:text-slate-600'}`}>
            {tab === 'users' ? 'Usuarios' : tab === 'config' ? 'Configuración' : 'Logs'}
          </button>
        ))}
        <div className="flex-1 flex justify-end items-center pb-1">
          <button onClick={loadData} className="bg-slate-800 text-white text-[10px] font-black uppercase tracking-widest px-4 py-2 rounded-lg hover:bg-slate-700 transition">
            <i className="fa-solid fa-arrows-rotate mr-2"></i>Actualizar
          </button>
        </div>
      </div>

      {/* Config tab */}
      {activeTab === 'config' && (
        <div className="space-y-8">
          {/* Compliance Section */}
          <section className="bg-white rounded-3xl shadow-xl border border-slate-200 p-6">
            <h2 className="text-lg font-black uppercase tracking-tight text-slate-800 mb-4 flex items-center gap-3">
              <i className="fa-solid fa-target text-blue-600"></i> Configuración de Cumplimiento
            </h2>
            <div className="space-y-4">
              <div>
                <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2">Tipo de cumplimiento</label>
                <select
                  className="w-full border border-slate-200 rounded-xl px-4 py-3 text-sm font-bold focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none"
                  onChange={e => setEditConfig(c => ({ ...c, compliance: { ...c.compliance, type: e.target.value as ComplianceType } }))}
                >
                  <option value="programadas" selected={config.compliance.type === 'programadas'}>programadas</option>
                  <option value="programadas + reprogramadas" selected={config.compliance.type === 'programadas + reprogramadas'}>programadas + reprogramadas</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2">Porcentaje de target</label>
                <input
                  type="number"
                  className="w-full border border-slate-200 rounded-xl px-4 py-3 text-sm font-bold outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  value={config.compliance.targetPercentage}
                  onChange={e => setEditConfig(c => ({ ...c, compliance: { ...c.compliance, targetPercentage: parseInt(e.target.value) || 80 } }))}
                  placeholder="80"
                />
              </div>
            </div>
          </section>

          {/* Quarters Section */}
          <section className="bg-white rounded-3xl shadow-xl border border-slate-200 p-6">
            <h2 className="text-lg font-black uppercase tracking-tight text-slate-800 mb-4 flex items-center gap-3">
              <i className="fa-solid fa-calendar-text text-blue-600"></i> Órdenes por Quarter (Medioambiente)
            </h2>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2">Target Q1</label>
                <input
                  type="number"
                  className="w-full border border-slate-200 rounded-xl px-4 py-3 text-sm font-bold outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  value={editConfig.quarters.q1Target}
                  onChange={e => setEditConfig(c => ({ ...c, quarters: { ...c.quarters, q1Target: parseInt(e.target.value) || 0 } }))}
                  placeholder="0"
                />
              </div>
              <div>
                <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2">Target Q2</label>
                <input
                  type="number"
                  className="w-full border border-slate-200 rounded-xl px-4 py-3 text-sm font-bold outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  value={editConfig.quarters.q2Target}
                  onChange={e => setEditConfig(c => ({ ...c, quarters: { ...c.quarters, q2Target: parseInt(e.target.value) || 0 } }))}
                  placeholder="0"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4 mt-4">
              <div>
                <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2">Target Q3</label>
                <input
                  type="number"
                  className="w-full border border-slate-200 rounded-xl px-4 py-3 text-sm font-bold outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  value={editConfig.quarters.q3Target}
                  onChange={e => setEditConfig(c => ({ ...c, quarters: { ...c.quarters, q3Target: parseInt(e.target.value) || 0 } }))}
                  placeholder="0"
                />
              </div>
              <div>
                <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2">Target Q4</label>
                <input
                  type="number"
                  className="w-full border border-slate-200 rounded-xl px-4 py-3 text-sm font-bold outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  value={editConfig.quarters.q4Target}
                  onChange={e => setEditConfig(c => ({ ...c, quarters: { ...c.quarters, q4Target: parseInt(e.target.value) || 0 } }))}
                  placeholder="0"
                />
              </div>
            </div>
          </section>

          {/* Weeks Section */}
          <section className="bg-white rounded-3xl shadow-xl border border-slate-200 p-6">
            <h2 className="text-lg font-black uppercase tracking-tight text-slate-800 mb-4 flex items-center gap-3">
              <i className="fa-solid fa-number text-blue-600"></i> Semanas por Año
            </h2>
            <p className="text-[10px] text-slate-500 mb-4">Para 2027 y en adelante, define cuántas semanas tiene el año</p>
            <div>
              <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2">Cantidad de semanas</label>
              <input
                type="number"
                className="w-full border border-slate-200 rounded-xl px-4 py-3 text-sm font-bold outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                value={editConfig.weeks.weeksPerYear}
                onChange={e => setEditConfig(c => ({ ...c, weeks: { ...c.weeks, weeksPerYear: parseInt(e.target.value) || 52 } }))}
                placeholder="52"
              />
            </div>
          </section>

          {/* Teams Section */}
          <section className="bg-white rounded-3xl shadow-xl border border-slate-200 p-6">
            <h2 className="text-lg font-black uppercase tracking-tight text-slate-800 mb-4 flex items-center gap-3">
              <i className="fa-solid fa-building text-blue-600"></i> Equipos de Trabajo
            </h2>
            <p className="text-[10px] text-slate-500 mb-4">Configura los equipos y sub-equipos. Cada equipo puede tener un rosterId para el sistema 14x14.</p>

            <section className="bg-white rounded-3xl shadow-xl border border-slate-200 p-4">
              <h3 className="text-xs font-black uppercase tracking-tight text-slate-800 mb-3 flex items-center gap-2">
                <i className="fa-solid fa-user-group text-blue-600"></i> Agregar Nuevo Equipo
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <input
                  className="w-full border border-slate-200 rounded-xl px-4 py-3 text-sm font-bold outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  placeholder="Nombre del nuevo equipo..."
                  value={newTeamName}
                  onChange={e => setNewTeamName(e.target.value)}
                />
                <button onClick={addTeam} className="bg-slate-900 text-white text-[10px] font-black px-5 py-3 rounded-xl hover:bg-slate-700 transition uppercase tracking-widest">
                  + Agregar Equipo
                </button>
              </div>
            </section>

            <div className="space-y-4">
              {editConfig.teams.map(team => (
                <div key={team.id} className="border border-slate-200 rounded-2xl p-5 space-y-3">
                  <div className="flex gap-3 items-center">
                    <select
                      className="border border-slate-200 rounded-lg px-3 py-2 text-sm outline-none"
                      value={team.icon}
                      onChange={e => updateTeam(team.id, { icon: e.target.value })}
                    >
                      {TEAM_ICONS.map(ic => <option key={ic} value={ic}>{ic.replace('fa-', '')}</option>)}
                    </select>
                    <input
                      className="flex-1 border border-slate-200 rounded-xl px-3 py-2 text-sm font-bold outline-none focus:border-blue-400"
                      value={team.name}
                      onChange={e => updateTeam(team.id, { name: e.target.value })}
                      placeholder="Nombre del equipo"
                    />
                  </div>
                  <div className="pl-2">
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">Sub-equipos</p>
                    <div className="flex flex-wrap gap-2 mb-2">
                      {team.subteams.map(st => (
                        <span key={st} className="bg-blue-50 text-blue-700 text-[10px] font-bold px-3 py-1 rounded-full flex items-center gap-2 border border-blue-200">
                          {st}
                          <button onClick={() => removeSubteam(team.id, st)} className="text-blue-400 hover:text-red-500 transition">
                            <i className="fa-solid fa-xmark text-[9px]"></i>
                          </button>
                        </span>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <input
                        className="flex-1 border border-slate-200 rounded-lg px-3 py-1.5 text-xs outline-none focus:border-blue-400"
                        placeholder="+ Agregar sub-equipo"
                        value={newSubteamInputs[team.id] || ''}
                        onChange={e => setNewSubteamInputs(p => ({ ...p, [team.id]: e.target.value }))}
                        onKeyDown={e => e.key === 'Enter' && addSubteam(team.id)}
                      />
                      <button onClick={() => addSubteam(team.id)} className="bg-blue-600 text-white text-[10px] font-black px-3 py-1.5 rounded-lg hover:bg-blue-700 transition">
                        Agregar
                      </button>
                    </div>
                  </div>
                  <div className="mt-3">
                    <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2">Roster ID</label>
                    <input
                      className="w-full border border-slate-200 rounded-xl px-4 py-3 text-sm font-bold outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                      value={team.rosterId || ''}
                      onChange={e => updateTeam(team.id, { rosterId: e.target.value }) }
                      placeholder="ID del roster 14x14 (ej. R01, Equipos-1, etc.)"
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-end">
              <button onClick={handleSaveConfig} disabled={isSavingConfig}
                className="bg-blue-600 text-white px-10 py-4 rounded-2xl font-black uppercase text-sm hover:bg-blue-700 transition shadow-xl shadow-blue-500/20 active:scale-95 disabled:opacity-50 flex items-center gap-3">
                {isSavingConfig ? <><i className="fa-solid fa-spinner fa-spin"></i> Guardando...</> : <><i className="fa-solid fa-floppy-disk"></i> Guardar Configuración</>}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};