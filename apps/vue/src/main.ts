import { createApp } from 'vue'
import App from './App.vue'
import '../../../shared/demo.css'

const root = document.getElementById('app')

if (!root) {
  throw new Error('Vue root element #app not found.')
}

createApp(App).mount(root)
