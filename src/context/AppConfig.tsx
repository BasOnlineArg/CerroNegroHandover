import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { databases, DATABASE_ID, COLLECTIONS } from '../appwrite';
import { CompanySettings, ComplianceConfig, QuarterConfig, WeeksConfig, UserRole, TeamConfig } from '../types';

export type { CompanySettings, ComplianceConfig, QuarterConfig, WeeksConfig, UserRole, TeamConfig };

export const DEFAULT_CONFIG: CompanySettings = {
  companyName: 'Mi Empresa',
  compliance: {
    type: 'programadas',
    targetPercentage: 80,
  },
  quarters: {
    q1Target: 0,
    q2Target: 0,
    q3Target: 0,
    q4Target: 0,
  },
  weeks: {
    weeksPerYear: 52,
  },
  teams: [
    { id: 'operations',  name: 'Operaciones',       icon: 'fa-gears',              subteams: [] },
    { id: 'engineering', name: 'Ingeniería',         icon: 'fa-screwdriver-wrench', subteams: [] },
    { id: 'maintenance', name: 'Mantenimiento',      icon: 'fa-toolbox',            subteams: [] },
    { id: 'quality',     name: 'Control de Calidad', icon: 'fa-circle-check',       subteams: [] },
    { id: 'logistics',   name: 'Logística',          icon: 'fa-truck',              subteams: [] },
    { id: 'support',     name: 'Soporte',            icon: 'fa-headset',            subteams: [] },
  ],
};

const CONFIG_DOC_ID = 'app-config';

interface AppConfigContextType {
  config: CompanySettings;
  saveConfig: (newConfig: CompanySettings) => Promise<void>;
  isLoadingConfig: boolean;
}

const AppConfigContext = createContext<AppConfigContextType>({
  config: DEFAULT_CONFIG,
  saveConfig: async () => {},
  isLoadingConfig: true,
});

const AppConfigProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [config, setConfig] = useState<CompanySettings>(DEFAULT_CONFIG);
  const [isLoadingConfig, setIsLoadingConfig] = useState(true);

  useEffect(() => {
    databases.getDocument(DATABASE_ID, COLLECTIONS.SETTINGS, CONFIG_DOC_ID)
      .then(doc => {
        const parsedTeams = doc.teamsJson ? JSON.parse(doc.teamsJson) : DEFAULT_CONFIG.teams;
        setConfig({
          companyName: doc.companyName || DEFAULT_CONFIG.companyName,
          compliance: {
            type: doc.complianceType || DEFAULT_CONFIG.compliance.type,
            targetPercentage: doc.complianceTargetPercentage || DEFAULT_CONFIG.compliance.targetPercentage,
          },
          quarters: {
            q1Target: doc.q1Target !== undefined ? doc.q1Target : DEFAULT_CONFIG.quarters.q1Target,
            q2Target: doc.q2Target !== undefined ? doc.q2Target : DEFAULT_CONFIG.quarters.q2Target,
            q3Target: doc.q3Target !== undefined ? doc.q3Target : DEFAULT_CONFIG.quarters.q3Target,
            q4Target: doc.q4Target !== undefined ? doc.q4Target : DEFAULT_CONFIG.quarters.q4Target,
          },
          weeks: {
            weeksPerYear: doc.weeksPerYear !== undefined ? doc.weeksPerYear : DEFAULT_CONFIG.weeks.weeksPerYear,
          },
          teams: parsedTeams.map((t: any) => ({
            id: t.id || crypto.randomUUID(),
            name: t.name || DEFAULT_CONFIG.teams.find(x => x.id === t.id)?.name || t.name,
            icon: t.icon || DEFAULT_CONFIG.teams.find(x => x.id === t.id)?.icon || 'fa-folder',
            subteams: t.subteams || [],
            rosterId: t.rosterId,
          })),
        });
      })
      .catch(() => setConfig(DEFAULT_CONFIG))
      .finally(() => setIsLoadingConfig(false));
  }, []);

  const saveConfig = useCallback(async (newConfig: CompanySettings) => {
    const data = {
      companyName: newConfig.companyName,
      complianceType: newConfig.compliance.type,
      complianceTargetPercentage: newConfig.compliance.targetPercentage,
      q1Target: newConfig.quarters.q1Target,
      q2Target: newConfig.quarters.q2Target,
      q3Target: newConfig.quarters.q3Target,
      q4Target: newConfig.quarters.q4Target,
      weeksPerYear: newConfig.weeks.weeksPerYear,
      teamsJson: JSON.stringify(newConfig.teams.map((t: any) => ({
        id: t.id,
        name: t.name,
        icon: t.icon,
        subteams: t.subteams,
        rosterId: t.rosterId,
      }))),
    };
    try {
      await databases.updateDocument(DATABASE_ID, COLLECTIONS.SETTINGS, CONFIG_DOC_ID, data);
    } catch {
      await databases.createDocument(DATABASE_ID, COLLECTIONS.SETTINGS, CONFIG_DOC_ID, data);
    }
    setConfig(newConfig);
  }, []);

  return (
    <AppConfigContext.Provider value={{ config, saveConfig, isLoadingConfig }}>
      {children}
    </AppConfigContext.Provider>
  );
};

export const useAppConfig = () => useContext(AppConfigContext);
export { AppConfigProvider };