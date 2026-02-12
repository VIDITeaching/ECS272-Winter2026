import { createApp } from 'vue'
// @ts-ignore: allow side-effect CSS import without type declarations
import './style.css'
import App from './App.vue'

import { createPinia } from "pinia";

// @ts-ignore: allow side-effect CSS import without type declarations
import 'vuetify/styles'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import { md3 } from 'vuetify/blueprints'


const vuetify = createVuetify({
    components,
    directives,
    blueprint: md3,
})
  
const app = createApp(App);
app.use(vuetify)
app.use(createPinia()) // Only needed if you are using Pinia
app.mount('#app')