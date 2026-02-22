class CreateDocs < ActiveRecord::Migration[8.1]
  def change
    create_table :docs do |t|
      t.string :name
      t.string :category
      t.integer :code
      t.string :status
      t.references :vault, null: false, foreign_key: true

      t.timestamps
    end
  end
end
