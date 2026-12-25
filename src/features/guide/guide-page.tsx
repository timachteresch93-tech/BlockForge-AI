import { Page } from "@/components/page";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { FAQ } from "./guide-content";
import { GuideText } from "./guide-text";
import { StepList } from "./step-list";

export function GuidePage() {
  return (
    <Page
      className="max-w-3xl"
      title="Anleitung"
      description="In sechs Schritten von der Idee zum fertigen Plugin."
    >
      <StepList />
      <h2 className="mt-10 mb-2 font-semibold text-lg">Häufige Fragen</h2>
      <Accordion type="multiple">
        {FAQ.map(({ question, answer }) => (
          <AccordionItem key={question} value={question}>
            <AccordionTrigger>{question}</AccordionTrigger>
            <AccordionContent>
              <GuideText>{answer}</GuideText>
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </Page>
  );
}
