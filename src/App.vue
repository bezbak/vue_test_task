<script lang="ts" setup>
import { reactive, computed, onMounted, watch } from 'vue'
import { useAccountsStore } from './store/accaounts'


/* --- локальные типы для редактора данных --- */
type EditAccount = {
  id: string
  labelsRaw: string // текстовое поле меток, разделенный ;
  type: 'LDAP' | 'Локальная'
  login: string
  password: string | null
}

const store = useAccountsStore()
store.load()

const accounts = computed(() => store.accounts)

// edits — локальные буферы для каждого аккаунта (сохраняются в store при blur/change)
const edits: Record<string, EditAccount> = reactive({})

// errors map: { [id]: { field: boolean } }
const errors: Record<string, Record<string, boolean>> = reactive({})

function initEdit(accId: string) {
  if (edits[accId]) return
  const acc = store.accounts.find(a => a.id === accId)
  if (!acc) return
  edits[accId] = {
    id: acc.id,
    labelsRaw: acc.labels.map(l => l.text).join('; '),
    type: acc.type,
    login: acc.login,
    password: acc.password === null ? '' : (acc.password ?? ''),
  }
  errors[accId] = {}
}

// Инициализируем редакторы для существующих аккаунтов
onMounted(() => {
  store.accounts.forEach(a => initEdit(a.id))
})

// Когда появится новый аккаунт в стора — инициализируем
watch(
  () => store.accounts.map(a => a.id),
  (ids) => {
    ids.forEach(id => initEdit(id))
  },
  { immediate: true }
)

function onAdd() {
  const id = store.addAccount()
  // инициализируем редактор
  initEdit(id)
}

function onDelete(id: string) {
  delete edits[id]
  delete errors[id]
  store.deleteAccount(id)
}

function parseLabelsRaw(raw: string) {
  // split by ;, trim, filter empty, limit each to 50 chars
  return raw.split(';')
    .map(s => s.trim())
    .filter(s => s.length > 0)
    .map(s => ({ text: s.slice(0, 50) }))
}

function validateEdit(edit: EditAccount) {
  const e: Record<string, boolean> = {}
  // labels: optional, but overall raw length max 50? Spec: 'Метка - Необязательное. Максимум 50 символов.'
  if (edit.labelsRaw.trim().length > 50) e.labels = true
  // login required, max 100
  if (!edit.login || edit.login.trim().length === 0) e.login = true
  if (edit.login && edit.login.length > 100) e.login = true
  // password required only for Локальная
  if (edit.type === 'Локальная') {
    if (!edit.password || (typeof edit.password === 'string' && edit.password.length === 0)) e.password = true
    if (edit.password && edit.password.length > 100) e.password = true
  }
  return e
}

function hasError(id: string, field: string) {
  return !!(errors[id] && errors[id][field])
}

function commitEdit(id: string) {
  const edit = edits[id]
  if (!edit) return
  const e = validateEdit(edit)
  errors[id] = e
  const hasAnyError = Object.keys(e).length > 0
  if (hasAnyError) return

  // преобразуем labels в массив объектов
  const labels = parseLabelsRaw(edit.labelsRaw)

  // Подготовим payload
  const payload = {
    labels,
    type: edit.type,
    login: edit.login.slice(0, 100),
    password: edit.type === 'LDAP' ? null : (edit.password ? String(edit.password).slice(0, 100) : ''),
  }

  store.updateAccount(id, payload)
}

function onBlur(id: string, field: string) {
  // при потере фокуса — коммитим
  commitEdit(id)
}

function onTypeChange(id: string) {
  // при смене типа — если LDAP, обнуляем локальное password
  const ed = edits[id]
  if (!ed) return
  if (ed.type === 'LDAP') ed.password = ''
  // сразу сохраняем
  commitEdit(id)
}


const passwordVisible: Record<string, boolean> = reactive({})


function togglePassword(id: string) {
  passwordVisible[id] = !passwordVisible[id]
}
</script>

<template>
  <div class="wrap">
    <header class="header">
      <h2>Учетные записи</h2>
      <button class="add-btn" @click="onAdd">+</button>
    </header>

    <p class="hint"> <img src="../public/question.png" width="20px" alt="">Для указания нескольких меток для одной пары
      логин/пароль
      используйте разделитель <code>;</code></p>

    <div v-if="accounts.length === 0" class="empty">Записей пока нет — нажмите "+" чтобы добавить</div>

    <table class="accounts-table" v-else>
      <thead>
        <tr>
          <th>Метка</th>
          <th>Тип записи</th>
          <th>Логин</th>
          <th>Пароль</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="acc in accounts" :key="acc.id">
          <td>
            <input :class="{ error: hasError(acc.id, 'labels') }" v-model="edits[acc.id].labelsRaw"
              @blur="onBlur(acc.id, 'labels')" placeholder="Например: XXX; YYYYY" maxlength="200" />
          </td>
          <td>
            <select v-model="edits[acc.id].type" @change="onTypeChange(acc.id)">
              <option value="LDAP">LDAP</option>
              <option value="Локальная">Локальная</option>
            </select>
          </td>
          <td>
            <input :class="{ error: hasError(acc.id, 'login') }" v-model="edits[acc.id].login"
              @blur="onBlur(acc.id, 'login')" maxlength="100" />
          </td>
          <td class="password-cell">
            <div v-if="edits[acc.id].type === 'Локальная'" class="password-wrapper">
              <input :class="{ error: hasError(acc.id, 'password') }" v-model="edits[acc.id].password"
                @blur="onBlur(acc.id, 'password')" maxlength="100"
                :type="passwordVisible[acc.id] ? 'text' : 'password'" />
              <button type="button" class="eye-btn" @click="togglePassword(acc.id)">
                {{ passwordVisible[acc.id] ? '🙈' : '👁️' }}
              </button>
            </div>
            <span v-else>-</span>
          </td>
          <td class="actions">
            <button class="del" @click="onDelete(acc.id)">Удалить</button>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
.wrap {
  max-width: 900px;
  margin: 16px auto;
  padding: 12px;
  font-family: Inter, Roboto, Arial;
}

.header {
  display: flex;
  align-items: center;
  gap: 20px;
}

.add-btn {
  font-size: 20px;
  padding: 5px 10px;
  cursor: pointer;
  background-color: transparent;
  border: 1px solid rgba(0, 0, 0, 0.511);
  border-radius: 5px;
}

.hint {
  background: #f5f7fa;
  padding: 8px;
  border-radius: 6px;
  margin: 10px 0;
  color: #3a3a3a;
  display: flex;
  align-items: center;
  gap: 20px;
}

.list {
  margin-top: 12px
}

.account-card {
  border: 1px solid #e6e6e6;
  padding: 12px;
  border-radius: 8px;
  margin-bottom: 10px
}

.row {
  margin-bottom: 8px;
  display: flex;
  flex-direction: column
}

.row.two-cols {
  display: flex;
  gap: 12px
}

.row label {
  font-size: 13px;
  color: #333;
  margin-bottom: 6px
}

input,
select {
  padding: 8px;
  border: 1px solid #ddd;
  border-radius: 6px;
  font-size: 14px
}

.actions {
  display: flex;
  justify-content: flex-end
}

.del {
  background: #fff;
  border: 1px solid #e75;
  color: #e33;
  padding: 6px 10px;
  border-radius: 6px;
  cursor: pointer
}

.error {
  border-color: #e33 !important
}

.empty {
  padding: 20px;
  text-align: center;
  color: #666
}
</style>