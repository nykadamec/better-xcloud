import { ButtonStyle, CE, createButton, escapeCssSelector } from "@/utils/html";
import { NavigationDialog, type NavigationElement } from "./navigation-dialog";
import { BxIcon } from "@/utils/bx-icon";
import { t } from "@/utils/translation";
import { BxEvent } from "@/utils/bx-event";
import { BxLogger } from "@/utils/bx-logger";
import { SettingsProfilesManager } from "@/modules/settings-profiles-manager";
import type { SettingsProfile } from "@/utils/local-db/settings-profiles-table";
import { copyToClipboard } from "@/utils/utils";

export class SettingsProfilesDialog extends NavigationDialog {
    private static instance: SettingsProfilesDialog;
    public static getInstance = () => SettingsProfilesDialog.instance ?? (SettingsProfilesDialog.instance = new SettingsProfilesDialog());
    private readonly LOG_TAG = 'SettingsProfilesDialog';

    private $profilesList!: HTMLElement;
    private profiles: SettingsProfile[] = [];

    private constructor() {
        super();
        BxLogger.info(this.LOG_TAG, 'constructor()');
        this.setupDialog();
    }

    private setupDialog() {
        const $fragment = CE('div', { class: 'bx-centered-dialog' },
            CE('div', { class: 'bx-dialog-title' },
                CE('p', false, t('settings-profile')),
                CE('button', {
                    class: 'bx-dialog-close',
                    'aria-label': t('close'),
                }),
            ),
        );

        this.$profilesList = CE('div', { class: 'bx-profiles-list' });

        const $actions = CE('div', { class: 'bx-profile-actions' },
            createButton({
                label: t('create-profile'),
                style: ButtonStyle.PRIMARY,
                icon: BxIcon.NEW,
                onClick: () => this.showCreateProfileDialog(),
            }),
        );

        $fragment.appendChild(this.$profilesList);
        $fragment.appendChild($actions);
        this.$container = $fragment;

        this.setupNavigation();
    }

    private async renderProfiles() {
        this.profiles = await SettingsProfilesManager.getAllProfiles();
        this.$profilesList.innerHTML = '';

        if (this.profiles.length === 0) {
            this.$profilesList.appendChild(
                CE('p', { class: 'bx-profiles-empty' }, t('no-profiles'))
            );
            return;
        }

        for (const profile of this.profiles) {
            const $item = this.createProfileItem(profile);
            this.$profilesList.appendChild($item);
        }
    }

    private createProfileItem(profile: SettingsProfile): HTMLElement {
        const isActive = SettingsProfilesManager.getActiveProfileId() === profile.id;
        const autoApplyCount = profile.autoApplyTo?.length ?? 0;

        const $info = CE('div', { class: 'bx-profile-info' },
            CE('p', { class: 'bx-profile-name' }, profile.name),
            CE('p', { class: 'bx-profile-meta' },
                autoApplyCount > 0
                    ? t('auto-apply-count').replace('{count}', String(autoApplyCount))
                    : t('manual-only'),
                profile.description ? ` — ${profile.description}` : '',
            ),
        );

        const $buttons = CE('div', { class: 'bx-profile-buttons' },
            createButton({
                label: t('apply'),
                style: isActive ? ButtonStyle.DISABLED : ButtonStyle.NORMAL,
                icon: BxIcon.CHECK,
                onClick: () => profile.id && SettingsProfilesManager.applyProfile(profile.id),
                disabled: isActive,
            }),
            createButton({
                label: t('edit'),
                style: ButtonStyle.NORMAL,
                icon: BxIcon.PENCIL,
                onClick: () => this.showEditProfileDialog(profile),
            }),
            createButton({
                label: t('export'),
                style: ButtonStyle.NORMAL,
                icon: BxIcon.UPLOAD,
                onClick: async () => {
                    if (!profile.id) return;
                    const json = await SettingsProfilesManager.exportProfile(profile.id);
                    copyToClipboard(json);
                    Toast.show(t('settings-profile'), t('profile-exported'));
                },
            }),
            createButton({
                label: t('delete'),
                style: ButtonStyle.DANGER,
                icon: BxIcon.TRASH,
                onClick: () => {
                    if (!profile.id) return;
                    if (!confirm(t('confirm-delete-profile').replace('{name}', profile.name))) return;
                    SettingsProfilesManager.deleteProfile(profile.id);
                    this.renderProfiles();
                },
            }),
        );

        return CE('div', {
            class: 'bx-profile-item' + (isActive ? ' bx-profile-active' : ''),
            'data-profile-id': profile.id,
        }, $info, $buttons);
    }

    private async showCreateProfileDialog() {
        const name = prompt(t('enter-profile-name'));
        if (!name) return;

        await SettingsProfilesManager.createProfile(name);
        this.renderProfiles();
    }

    private async showEditProfileDialog(profile: SettingsProfile) {
        const newName = prompt(t('enter-profile-name'), profile.name);
        if (newName === null) return; // cancelled

        if (!profile.id) return;
        if (newName && newName !== profile.name) {
            await SettingsProfilesManager.updateProfile(profile.id, newName);
        }

        // Show auto-apply editor
        const currentSlugs = profile.autoApplyTo ?? [];
        const newSlugsStr = prompt(
            t('auto-apply-games-prompt') + '\n\n' + t('auto-apply-games-hint'),
            currentSlugs.join(', ')
        );
        if (newSlugsStr !== null) {
            const newSlugs = newSlugsStr.split(',').map(s => s.trim()).filter(Boolean);
            await SettingsProfilesManager.setAutoApply(profile.id, newSlugs);
        }

        this.renderProfiles();
    }

    override async show() {
        await this.renderProfiles();
        super.show();
    }

    private setupNavigation() {
        // Focus first profile item
        this.on('shown', () => {
            const first = this.$profilesList.querySelector<HTMLElement>('.bx-profile-item');
            first?.focus();
        });
    }
}

// Inline Toast-like notification (reuses existing Toast pattern)
import { Toast } from "@/utils/toast";
