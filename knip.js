/** @type {import('knip').KnipConfig} */
const config = {
    // A published type built on another, such as CountryValues on CountryKeys, keeps both exported
    ignoreExportsUsedInFile: { type: true },
}

export default config
