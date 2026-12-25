import { useForm } from "@tanstack/react-form";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Page } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldTitle,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { MAX_PROJECT_NAME } from "@/domain/project";
import { isSoftware, pickVersion, SOFTWARE, type SoftwareId } from "@/domain/software";
import { ImportButton } from "@/features/home/import-button";
import { createProject } from "@/stores/projects";
import { getSettings } from "@/stores/settings";
import { ProjectSummary } from "./project-summary";
import { SoftwarePicker } from "./software-picker";
import { VersionPicker } from "./version-picker";

const schema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Bitte gib einen Namen ein")
      .max(MAX_PROJECT_NAME, `Höchstens ${MAX_PROJECT_NAME} Zeichen`),
    sw: z.custom<SoftwareId>(isSoftware),
    ver: z.string(),
  })
  .refine(({ sw, ver }) => SOFTWARE[sw].versions.includes(ver), {
    path: ["ver"],
    message: "Diese Version gibt es für die gewählte Software nicht",
  });

export function NewProjectPage() {
  const navigate = useNavigate();
  const [switched, setSwitched] = useState("");
  const [defaultValues] = useState(() => {
    const { defSw, defVer } = getSettings();
    return { name: "MeinProjekt", sw: defSw, ver: defVer };
  });
  const form = useForm({
    defaultValues,
    validators: { onChange: schema },
    onSubmit: async ({ value }) => {
      const { name } = createProject(value);
      toast.success(`Projekt „${name}“ erstellt`);
      await navigate({ to: "/workspace" });
    },
  });

  const changeSoftware = (sw: SoftwareId) => {
    const before = form.state.values.ver;
    const ver = pickVersion(sw, before);
    form.setFieldValue("sw", sw);
    form.setFieldValue("ver", ver);
    setSwitched(
      ver === before || SOFTWARE[sw].own
        ? ""
        : `${sw} gibt es nicht für ${before}. Gewählt ist jetzt ${ver}.`,
    );
  };

  return (
    <Page
      title="Neues Projekt"
      description="Wähle Software und Version. Java-Version und Build-Dateien kommen automatisch dazu."
      actions={<ImportButton variant="outline" />}
    >
      <div className="@container">
        <form
          noValidate
          className="grid items-start gap-6 @2xl:grid-cols-[1fr_18rem] @4xl:grid-cols-[1fr_20rem]"
          onSubmit={(event) => {
            event.preventDefault();
            void form.handleSubmit();
          }}
        >
          <FieldGroup className="min-w-0 gap-5">
            <form.Field name="name">
              {(field) => {
                const invalid = !field.state.meta.isValid;
                return (
                  <Field data-invalid={invalid}>
                    <FieldLabel htmlFor="name">Projektname</FieldLabel>
                    <Input
                      id="name"
                      className="bg-card"
                      maxLength={MAX_PROJECT_NAME}
                      autoComplete="off"
                      spellCheck={false}
                      value={field.state.value}
                      aria-invalid={invalid}
                      onChange={(event) => field.handleChange(event.target.value)}
                      onFocus={(event) => event.target.select()}
                    />
                    <FieldError errors={field.state.meta.errors} />
                  </Field>
                );
              }}
            </form.Field>
            <form.Field name="sw">
              {(field) => (
                <Field>
                  <FieldTitle>Software</FieldTitle>
                  <SoftwarePicker value={field.state.value} onChange={changeSoftware} />
                </Field>
              )}
            </form.Field>
          </FieldGroup>

          <Card className="@2xl:sticky @2xl:top-0 @2xl:mt-7">
            <CardContent className="gap-5">
              <form.Subscribe selector={(state) => state.values.sw}>
                {(sw) => (
                  <form.Field name="ver">
                    {(field) => (
                      <Field>
                        <FieldLabel htmlFor="version">Version</FieldLabel>
                        <VersionPicker
                          id="version"
                          software={sw}
                          value={field.state.value}
                          onChange={(version) => {
                            field.handleChange(version);
                            setSwitched("");
                          }}
                        />
                        <FieldDescription className="text-xs" aria-live="polite">
                          {switched || versionHint(sw)}
                        </FieldDescription>
                        <FieldError errors={field.state.meta.errors} />
                      </Field>
                    )}
                  </form.Field>
                )}
              </form.Subscribe>
              <form.Subscribe selector={(state) => state.values}>
                {({ sw, ver }) => <ProjectSummary software={sw} version={ver} />}
              </form.Subscribe>
              <form.Subscribe selector={(state) => state.canSubmit && !state.isSubmitting}>
                {(ready) => (
                  <Button type="submit" size="lg" disabled={!ready}>
                    Projekt anlegen
                  </Button>
                )}
              </form.Subscribe>
            </CardContent>
          </Card>
        </form>
      </div>
    </Page>
  );
}

const versionHint = (sw: SoftwareId) =>
  SOFTWARE[sw].own
    ? `${sw} hat eigene Versionsnummern, unabhängig von Minecraft.`
    : "Nimm die Version, mit der du Minecraft spielst.";
