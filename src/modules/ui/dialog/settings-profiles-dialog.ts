import { ButtonStyle, CE, createButton, escapeCssSelector } from "@/utils/html";
import { NavigationDialog } from "./navigation-dialog";
import { BxIcon } from "@/utils/bx-icon";
import { t } from "@/utils/translation";
import { BxEvent } from "@/utils/bx-event";
import { BxLogger } from "@/utils/bx-logger";
import { SettingsProfilesManager, type SettingsProfile } from "@/modules/settings-profiles-manager";
import { SettingsProfilesTable } from "@/utils/local-db/settings-profiles-table";
import { copyToClipboard } from "@/utils/utils";
import { Toast } from "@/utils/toast";

interface ProfileEntry {
    id: number;
    name: string;
    description?: string;
    isDefault?: boolean;
    titleSlug?: string;
}

export class SettingsProfilesDialog extends NavigationDialog {
    $container!: HTMLElement;

    private profiles: ProfileEntry[] = [];
    private selectedProfileId: number | null = null;

    constructor() {
        super();
        this.init();
    }

    private async init() {
        await this.refresh();
        this.show();
    }

    private async refresh() {
        this.profiles = await SettingsProfilesTable.getAll();
        if (this.selectedProfileId === null && this.profiles.length > 0) {
            this.selectedProfileId = this.profiles[0].id;
        }
        await this.render();
    }

    private rendered = false;

    getDialog(): NavigationDialog { return this; }
    getContent(): HTMLElement { return this.$container; }
    focusIfNeeded(): void { /* no-op */ }

    protected onShow() {
        this.refresh();
    }

    private renderHeader(): HTMLElement {
        const $header = CE('div', {
            class: 'bx-dialog-header',
        });

        $header.appendChild(CE('h2', {
            class: 'bx-dialog-title',
        }, t('profiles')));

        $header.appendChild(createButton({
            icon: BxIcon.CLOSE,
            style: ButtonStyle.FOCUSABLE | ButtonStyle.DROP_SHADOW,
            onClick: () => this.hide(),
        }));

        return $header;
    }

    private renderProfileList(): HTMLElement {
        const $list = CE('div', {
            class: 'bx-profiles-list',
        });

        if (this.profiles.length === 0) {
            $list.appendChild(CE('p', {
                class: 'bx-profiles-empty',
            }, t('profiles-empty')));
            return $list;
        }

        for (const profile of this.profiles) {
            const $item = CE('div', {
                class: [
                    'bx-profile-item',
                    'bx-focusable',
                    profile.id === this.selectedProfileId ? 'bx-profile-item--selected' : '',
                ].join(' '),
                tabindex: 0,
                'data-id': profile.id.toString(),
            });

            const $info = CE('div', { class: 'bx-profile-info' },
                CE('span', { class: 'bx-profile-name' }, profile.name || t('profile-unnamed')),
                profile.description ? CE('span', { class: 'bx-profile-desc' }, profile.description) : null,
                profile.isDefault ? CE('span', { class: 'bx-profile-badge' }, t('profile-default')) : null,
                profile.titleSlug ? CE('span', { class: 'bx-profile-game' }, profile.titleSlug) : null,
            );

            $item.appendChild($info);

            $item.addEventListener('click', () => {
                this.selectedProfileId = profile.id;
                this.renderProfileList();
            });

            $list.appendChild($item);
        }

        return $list;
    }

    private renderActions(): HTMLElement {
        const $actions = CE('div', {
            class: 'bx-dialog-actions',
        });

        // New profile
        $actions.appendChild(createButton({
            label: t('new'),
            icon: BxIcon.NEW,
            style: ButtonStyle.PRIMARY | ButtonStyle.FOCUSABLE,
            onClick: () => this.actionNew(),
        }));

        // Apply
        $actions.appendChild(createButton({
            label: t('apply'),
            icon: BxIcon.POWER,
            style: ButtonStyle.FOCUSABLE,
            disabled: this.selectedProfileId === null,
            onClick: () => this.selectedProfileId !== null && this.actionApply(this.selectedProfileId),
        }));

        // Set default
        $actions.appendChild(createButton({
            label: t('profile-set-default'),
            icon: BxIcon.HOME,
            style: ButtonStyle.FOCUSABLE,
            disabled: this.selectedProfileId === null,
            onClick: () => this.selectedProfileId !== null && this.actionSetDefault(this.selectedProfileId),
        }));

        // Export
        $actions.appendChild(createButton({
            label: t('export'),
            icon: BxIcon.UPLOAD,
            style: ButtonStyle.FOCUSABLE,
            disabled: this.selectedProfileId === null,
            onClick: () => this.selectedProfileId !== null && this.actionExport(this.selectedProfileId),
        }));

        // Import
        $actions.appendChild(createButton({
            label: t('import'),
            icon: BxIcon.DOWNLOAD,
            style: ButtonStyle.FOCUSABLE,
            onClick: () => this.actionImport(),
        }));

        // Delete
        $actions.appendChild(createButton({
            label: t('delete'),
            icon: BxIcon.TRASH,
            style: ButtonStyle.DANGER | ButtonStyle.FOCUSABLE,
            disabled: this.selectedProfileId === null,
            onClick: () => this.selectedProfileId !== null && this.actionDelete(this.selectedProfileId),
        }));

        return $actions;
    }

    private async render() {
        this.$container = CE('div', {
            class: 'bx-dialog bx-profiles-dialog',
            role: 'dialog',
            'aria-label': t('profiles'),
        });

        this.$container.appendChild(this.renderHeader());
        this.$container.appendChild(this.renderProfileList());
        this.$container.appendChild(this.renderActions());

        const existing = (this.getDialog() as unknown as { $container: HTMLElement }).$container;
        if (existing) {
            existing.replaceWith(this.$container);
        } else {
            document.body.appendChild(this.$container);
        }

        this.show();
    }

    private async actionNew() {
        const name = prompt(`[${t('new')}] ${t('profile-name')}:`);
        if (!name?.trim()) return;

        const id = await SettingsProfilesManager.create({
            name: name.trim(),
            globalSettings: {},
            streamSettings: {},
            titleSlug: undefined,
        });

        this.selectedProfileId = id;
        await this.refresh();
    }

    private async actionApply(id: number) {
        await SettingsProfilesManager.applyProfile(id);
        this.hide();
    }

    private async actionSetDefault(id: number) {
        await SettingsProfilesManager.setDefaultProfile(id);
        await this.refresh();
    }

    private async actionExport(id: number) {
        const json = await SettingsProfilesManager.exportProfile(id);
        copyToClipboard(json);
        Toast.show(t('settings-profile'), t('profile-exported'));
    }

    private async actionImport() {
        const json = prompt(`[${t('import')}] ${t('settings-profile')} JSON:`);
        if (!json?.trim()) return;

        try {
            await SettingsProfilesManager.importProfile(json.trim());
            await this.refresh();
        } catch (e) {
            BxLogger.error('SettingsProfilesDialog', 'Import failed', e);
        }
    }

    private async actionDelete(id: number) {
        const profile = this.profiles.find(p => p.id === id);
        if (!profile) return;

        if (!confirm(t('confirm-delete-profile').replace('{name}', profile.name))) {
            return;
        }

        await SettingsProfilesManager.deleteProfile(id);

        if (this.selectedProfileId === id) {
            this.selectedProfileId = this.profiles.find(p => p.id !== id)?.id ?? null;
        }

        await this.refresh();
    }
}
