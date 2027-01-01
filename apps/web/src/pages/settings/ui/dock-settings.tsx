import type React from 'react';

import { DockEdge, PlatformKind, usePlatform } from '@murr/platform';
import { SettingSelect } from '@murr/ui/components/setting-select';
import { Switch } from '@murr/ui/primitives/switch';

import { DockPlace, useDockPreferences } from '../../../features/agent-dock';
import { useMessages } from '../../../shared/i18n';

import { SettingRow } from './setting-row';
import { SettingsSection } from './settings-section';

export const DockSettings: React.FC = () => {
  const { preferences, updatePreferences } = useDockPreferences();
  const { enabled, place, edge, autoHide } = preferences;
  const platform = usePlatform();
  const canFloat =
    platform.kind === PlatformKind.Desktop && Boolean(platform.dock);
  const t = useMessages('settingsPage');

  return (
    <SettingsSection title={t('dock')}>
      <SettingRow title={t('dockShow')} description={t('dockShowDescription')}>
        <Switch
          aria-label={t('dockShow')}
          checked={enabled}
          onCheckedChange={(checked) => updatePreferences({ enabled: checked })}
        />
      </SettingRow>
      {enabled && (
        <>
          {canFloat && (
            <SettingRow
              title={t('dockPlace')}
              description={t('dockPlaceDescription')}
            >
              <SettingSelect
                label={t('dockPlace')}
                options={{
                  [DockPlace.Screen]: t('dockPlaceScreen'),
                  [DockPlace.Window]: t('dockPlaceWindow'),
                }}
                value={place}
                onValueChange={(value) => updatePreferences({ place: value })}
              />
            </SettingRow>
          )}
          <SettingRow
            title={t('dockEdge')}
            description={t('dockEdgeDescription')}
          >
            <SettingSelect
              label={t('dockEdge')}
              options={{
                [DockEdge.Left]: t('dockEdgeLeft'),
                [DockEdge.Right]: t('dockEdgeRight'),
              }}
              value={edge}
              onValueChange={(value) => updatePreferences({ edge: value })}
            />
          </SettingRow>
          <SettingRow
            title={t('dockAutoHide')}
            description={t('dockAutoHideDescription')}
          >
            <Switch
              aria-label={t('dockAutoHide')}
              checked={autoHide}
              onCheckedChange={(checked) =>
                updatePreferences({ autoHide: checked })
              }
            />
          </SettingRow>
        </>
      )}
    </SettingsSection>
  );
};
