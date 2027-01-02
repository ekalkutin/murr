import { PlusIcon } from 'lucide-react';
import type React from 'react';

import { ChatsErrorCode } from '@murr/contracts/daemon/chats';
import { LinkStatus } from '@murr/link/client';
import { Button } from '@murr/ui/primitives/button';

import { useMessages } from '../../../shared/i18n';
import type { ChatAgent } from '../model/chats-source';
import { isOnline, type MachineChats } from '../model/machine-chats';
import { useAgentSkills } from '../model/use-agent-skills';
import { useChats } from '../model/use-chats';
import { useNewSkill } from '../model/use-new-skill';

import { LinkNotice } from './link-notice';
import { NewSkill } from './new-skill';
import { OfflineState } from './offline-state';
import { ScreenState } from './screen-state';
import { SkillDetails } from './skill-details';
import { SkillList } from './skill-list';
import { SplitView } from './split-view';
import { SplitViewSkeleton } from './split-view-skeleton';
import { useSkillReason } from './use-skill-reason';

type Props = {
  agent: ChatAgent;
  machine: NonNullable<ChatAgent['machine']>;
  state: MachineChats;
};

export const AgentSkills: React.FC<Props> = (props) => {
  const { agent, machine, state } = props;
  const { link } = state;
  const { reconnect } = useChats();
  const t = useMessages('agentSkills');
  const chats = useMessages('chats');
  const reasonOf = useSkillReason();
  const isConnected = isOnline(state);
  const skills = useAgentSkills(machine.id, agent.id, isConnected);
  const newSkill = useNewSkill(machine.id, agent.id, skills);
  const { skill: openSkill, failure } = skills;

  const renderContent = () => {
    if (link.status === LinkStatus.Offline)
      return (
        <OfflineState
          machineName={machine.name}
          failure={link.failure}
          onRetry={() => reconnect(machine.id)}
        />
      );
    if (failure === ChatsErrorCode.InvalidCommand)
      return (
        <ScreenState
          title={chats('machineOutdatedTitle', { machine: machine.name })}
        >
          {t('outdatedText')}
        </ScreenState>
      );
    if (!skills.skills && failure)
      return (
        <ScreenState
          title={t('unavailableTitle')}
          action={<Button onClick={skills.refresh}>{chats('retry')}</Button>}
        >
          {reasonOf(failure)}
        </ScreenState>
      );
    if (!skills.skills) return <SplitViewSkeleton label={t('loading')} />;

    const linkNotice = isConnected ? null : (
      <LinkNotice machine={machine} link={link} />
    );
    const newSplitViewPane = (
      <NewSkill
        machineId={machine.id}
        newSkill={newSkill}
        installed={skills.skills}
        isOnline={isConnected}
        linkNotice={linkNotice}
      />
    );
    if (!openSkill)
      return newSkill.isOpen ? (
        newSplitViewPane
      ) : (
        <ScreenState
          title={t('emptyTitle')}
          action={
            <Button disabled={!isConnected} onClick={newSkill.open}>
              <PlusIcon data-icon='inline-start' />
              {t('add')}
            </Button>
          }
        >
          {t('emptyText')} {t('ownSkillsNote')}
        </ScreenState>
      );
    return (
      <SplitView
        isItemOpen={newSkill.isOpen || skills.isChosen}
        list={
          <SkillList
            skills={skills.skills}
            openName={newSkill.isOpen ? null : openSkill.name}
            isOnline={isConnected}
            onOpen={(name) => {
              newSkill.close();
              skills.choose(name);
            }}
            onAdd={newSkill.open}
          />
        }
      >
        {newSkill.isOpen ? (
          newSplitViewPane
        ) : (
          <SkillDetails
            key={`${openSkill.name} ${openSkill.source.commit}`}
            machineId={machine.id}
            skill={openSkill}
            isJustAdded={skills.added === openSkill.name}
            isOnline={isConnected}
            linkNotice={linkNotice}
            onBack={() => skills.choose(null)}
            onRemove={skills.remove}
          />
        )}
      </SplitView>
    );
  };

  return (
    <div className='@container flex min-h-0 flex-1 flex-col'>
      {renderContent()}
    </div>
  );
};
