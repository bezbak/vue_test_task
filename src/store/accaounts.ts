// Pinia store: src/stores/accounts.ts
import { defineStore } from 'pinia'
export type LabelItem = { text: string }
export type AccountType = 'LDAP' | 'Локальная'


export type Account = {
    id: string
    labels: LabelItem[] // массив объектов { text }
    type: AccountType
    login: string
    password: string | null
}


const STORAGE_KEY = 'accounts_v1'


function uid() {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`
}


export const useAccountsStore = defineStore('accounts', {
    state: () => ({
        accounts: [] as Account[],
    }),
    actions: {
        load() {
            const raw = localStorage.getItem(STORAGE_KEY)
            if (raw) {
                try {
                    this.accounts = JSON.parse(raw)
                } catch (e) {
                    this.accounts = []
                }
            }
        },
        persist() {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(this.accounts))
        },
        addAccount() {
            const acc: Account = {
                id: uid(),
                labels: [],
                type: 'Локальная',
                login: '',
                password: '',
            }
            this.accounts.push(acc)
            this.persist()
            return acc.id
        },
        updateAccount(id: string, patch: Partial<Account>) {
            const idx = this.accounts.findIndex(a => a.id === id)
            if (idx === -1) return
            const updated = { ...this.accounts[idx], ...patch }
            // Если тип LDAP — пароль хранится как null
            if (updated.type === 'LDAP') updated.password = null
            this.accounts.splice(idx, 1, updated)
            this.persist()
        },
        deleteAccount(id: string) {
            this.accounts = this.accounts.filter(a => a.id !== id)
            this.persist()
        }
    }
})