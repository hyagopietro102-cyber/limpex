alter table public.analyses
  add column cleaned_data jsonb,
  add constraint analyses_cleaned_data_shape check (
    cleaned_data is null or
    case when jsonb_typeof(cleaned_data) = 'object'
      and jsonb_typeof(cleaned_data->'headers') = 'array'
      and jsonb_typeof(cleaned_data->'rows') = 'array'
    then jsonb_array_length(cleaned_data->'headers') = column_count
      and jsonb_array_length(cleaned_data->'rows') <= row_count
    else false end
  );
