import { useId } from 'react';
import { FilterDropdown } from '@/components/forms/FilterDropdown';
import type { AttributeInput, AttributeValue, ProductFieldValue } from '../../types';
import { Button } from '@/components/ui/button';

export function DynamicField({
  attribute,
  values,
  value,
  onChange,
  required,
  error,
}: {
  attribute: AttributeInput;
  values: AttributeValue[];
  value: ProductFieldValue;
  onChange: (value: ProductFieldValue) => void;
  required?: boolean;
  error?: string;
}) {
  const id = useId();
  const { config, inputType } = attribute;
  const description =
    [attribute.help ? id + '-help' : null, error ? id + '-error' : null]
      .filter(Boolean)
      .join(' ') || undefined;
  const common = { id, 'aria-describedby': description, 'aria-invalid': Boolean(error), required };
  const text = typeof value === 'string' ? value : '';
  let control;
  if (config.kind === 'choice') {
    if (inputType === 'multiselect') {
      control = (
        <select
          {...common}
          multiple
          size={Math.max(2, Math.min(5, values.length))}
          value={Array.isArray(value) ? value : []}
          onChange={(event) =>
            onChange(Array.from(event.currentTarget.selectedOptions, (option) => option.value))
          }
        >
          {values.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
      );
    } else if (inputType === 'checkbox' || inputType === 'radio' || inputType === 'color') {
      const multi = inputType === 'checkbox';
      const selected = Array.isArray(value) ? value : [text];
      control = (
        <div
          role="group"
          aria-labelledby={id + '-label'}
          aria-describedby={description}
          className="attribute-option-grid"
        >
          {values.map((item) => (
            <label className="attribute-option" key={item.id}>
              <input
                type={multi ? 'checkbox' : 'radio'}
                name={multi ? undefined : id}
                checked={selected.includes(item.id)}
                onChange={(event) =>
                  onChange(
                    multi
                      ? event.target.checked
                        ? [...selected, item.id]
                        : selected.filter((id) => id !== item.id)
                      : item.id,
                  )
                }
              />
              {inputType === 'color' && (
                <span
                  className="attribute-swatch"
                  style={{ backgroundColor: item.hex || undefined }}
                >
                  {item.image && <img src={item.image} alt="" />}
                </span>
              )}
              {item.label}
            </label>
          ))}
          {!values.length && <p className="muted">No active values available.</p>}
        </div>
      );
    } else
      control = (
        <FilterDropdown {...common} value={text} onChange={(event) => onChange(event.target.value)}>
          <option value="">{config.placeholder || 'Select ' + attribute.name}</option>
          {values.map((item) => (
            <option value={item.id} key={item.id}>
              {item.label}
            </option>
          ))}
        </FilterDropdown>
      );
  } else if (config.kind === 'boolean') {
    control = (
      <div className="attribute-inline">
        <Button
          id={id}
          role="switch"
          aria-checked={value === true}
          aria-labelledby={id + '-label'}
          aria-describedby={description}
          variant="outline"
          onClick={() => onChange(value !== true)}
        >
          {value === true ? 'Yes' : value === false ? 'No' : 'Set yes'}
        </Button>
        {value === '' && (
          <Button variant="ghost" onClick={() => onChange(false)}>
            Set no
          </Button>
        )}
        {value !== '' && (
          <Button variant="ghost" onClick={() => onChange('')}>
            Clear
          </Button>
        )}
      </div>
    );
  } else if (config.kind === 'date') {
    control = (
      <input
        {...common}
        type="date"
        min={config.min}
        max={config.max}
        value={text}
        onChange={(event) => onChange(event.target.value)}
      />
    );
  } else if (config.kind === 'number') {
    control = (
      <div className="attribute-inline">
        <input
          {...common}
          type="number"
          min={config.min}
          max={config.max}
          step={
            inputType === 'number'
              ? 1
              : config.precision === undefined
                ? 'any'
                : 10 ** -config.precision
          }
          placeholder={config.placeholder}
          value={text}
          onChange={(event) => onChange(event.target.value)}
        />
        {config.unit && <span className="muted">{config.unit}</span>}
      </div>
    );
  } else {
    const props = {
      ...common,
      minLength: config.minLength,
      maxLength: config.maxLength,
      placeholder: config.placeholder,
      value: text,
      onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        onChange(event.target.value),
    };
    control = inputType === 'textarea' ? <textarea rows={3} {...props} /> : <input {...props} />;
  }

  const options =
    config.kind === 'choice' &&
    (inputType === 'checkbox' || inputType === 'radio' || inputType === 'color');
  return (
    <div className="form-field attribute-dynamic-field">
      {options ? (
        <span id={id + '-label'} className="attribute-field-label">
          {attribute.name}
          {required && ' *'}
        </span>
      ) : (
        <label id={id + '-label'} htmlFor={id}>
          {attribute.name}
          {required && ' *'}
        </label>
      )}
      {control}
      {attribute.help && (
        <p id={id + '-help'} className="muted">
          {attribute.help}
        </p>
      )}
      {error && (
        <small role="alert" id={id + '-error'}>
          {error}
        </small>
      )}
    </div>
  );
}
