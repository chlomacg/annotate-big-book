import { shallowEqual, fontSizes, type Setter, fontOptions } from '@/lib/utils';
import { Field, Label } from '@headlessui/react';
import { Toggle } from '../ui/Toggle';
import { StepperSlider } from '../ui/StepperSlider';

export function ReaderSettingsMenu({
  menuOpen,
  settings,
  unsavedSettings,
  setUnsavedSettings,
}: {
  menuOpen: boolean;
  settings: Settings;
  unsavedSettings: Settings;
  setUnsavedSettings: Setter<Settings>;
}) {
  const toggleJustifyText = () => setUnsavedSettings({ ...unsavedSettings, justifyText: !unsavedSettings.justifyText });
  const setFontSize = (fontSize: FontSize) => setUnsavedSettings({ ...unsavedSettings, fontSize });
  const setFont = (font: Font) => setUnsavedSettings({ ...unsavedSettings, font });

  const pending = !shallowEqual(settings, unsavedSettings);

  return (
    <div
      className={`${menuOpen ? 'grid-rows-[1fr] border-b-border mb-4' : 'invisible grid-rows-[0fr] border-b-transparent mb-0'} grid border-b-2 transition-[grid-template-rows,margin-bottom,border-color,visibility] duration-500 ease-in-out mt-6 mx-8`}
    >
      <div className="overflow-hidden flex flex-col">
        <p role="status" className="text-right text-xs text-muted-foreground">
          {pending ? 'Applying…' : 'Changes save automatically'}
        </p>
        <div className="my-8 flex flex-col gap-6">
          <div className="mb-2 flex flex-row justify-between items-center">
            <span className="text-sm text-muted-foreground">A</span>
            <div className="w-[80%] relative">
              <StepperSlider
                steps={fontSizes}
                initialState={settings.fontSize}
                setState={setFontSize}
                name={'font-sizes'}
              />
              <div className="absolute top-4 flex justify-between w-full px-1.5 mt-2 text-xs">
                {fontSizes.map((_, i) => (
                  <span className="w-px h-1.5 bg-muted-foreground mb-1" key={i} />
                ))}
              </div>
            </div>
            <span className="text-lg text-muted-foreground">A</span>
          </div>
          <div className="flex flex-row justify-between text-muted-foreground text-sm">
            <span>Font</span>
            <select
              name="font"
              defaultValue={settings.font}
              id="font"
              onChange={(e) => setFont(e.target.value as Font)}
              className="mr-0.5"
            >
              {fontOptions.map((font, i) => (
                <option key={i} value={font} className="bg-background text-foreground">
                  {font.substring(5)}
                </option>
              ))}
            </select>
          </div>
          <Field className="flex flex-row justify-between">
            <Label className="text-muted-foreground text-sm">Justify text?</Label>
            <Toggle state={unsavedSettings.justifyText} onToggle={toggleJustifyText} />
          </Field>
        </div>
      </div>
    </div>
  );
}

export type Font = (typeof fontOptions)[number];
export type FontSize = (typeof fontSizes)[number];

export type Settings = {
  font: Font;
  fontSize: FontSize;
  justifyText: boolean;
};
