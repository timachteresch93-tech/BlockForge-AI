type GradleOptions = {
  pkg: string;
  java: number | null;
  plugins?: string;
  repos?: string[];
  extra?: string;
  deps: string[];
};

export function gradleJava({
  pkg,
  java,
  plugins = "",
  repos = [],
  extra = "",
  deps,
}: GradleOptions) {
  return `plugins {
    id 'java'${plugins}
}

group = '${pkg}'
version = '1.0.0'

repositories {
    mavenCentral()
${repos.map((url) => `    maven { url = '${url}' }`).join("\n")}
}

${extra}dependencies {
${deps.map((line) => `    ${line}`).join("\n")}
}

java {
    toolchain.languageVersion = JavaLanguageVersion.of(${java})
}

tasks.withType(JavaCompile).configureEach {
    options.encoding = 'UTF-8'
}
`;
}

export function gradleSettings(cls: string, repos: string[] = []) {
  const maven = repos.map((url) => `        maven { url = '${url}' }\n`).join("");
  return `pluginManagement {
    repositories {
${maven}        mavenCentral()
        gradlePluginPortal()
    }
}

plugins {
    id 'org.gradle.toolchains.foojay-resolver-convention' version '1.0.0'
}

rootProject.name = '${cls}'
`;
}
