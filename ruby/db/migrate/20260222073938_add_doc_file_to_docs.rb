class AddDocFileToDocs < ActiveRecord::Migration[8.1]
  def change
    add_column :docs, :doc_file, :string
  end
end
