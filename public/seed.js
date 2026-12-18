import {validate} from './domain.js'
// Endereços e nomes fictícios. As fotos ilustram os tipos de cozinha.
const examples=[
['Brasa do Sertão','Regional','$$','Rua das Acácias, 45',-6.8916,-38.559, 'Carnes na brasa, baião de dois e manteiga de garrafa para compartilhar.', '1544025162-d76694265947'],
['Forno de Pedra','Pizza','$$','Praça da Matriz, 18',-6.8874,-38.5638,'Pizza de longa fermentação, molho de tomate artesanal e manjericão fresco.','1574071318508-1cdbab80d002'],
['Grão da Vila','Café','$','Rua do Sol, 91',-6.8948,-38.5625,'Cafés especiais, bolos da casa e uma varanda para a pausa da tarde.','1517256064527-09c73fc73e38'],
['Ponto da Chapa','Hambúrguer','$$','Av. Central, 220',-6.8898,-38.5556,'Pão de batata, carne na chapa e maionese de ervas.','1568901346375-23c9450c58cd'],
['Mori Sushi','Japonesa','$$$','Rua das Flores, 103',-6.8879,-38.5687,'Combinados de sashimi, nigiri e maki preparados na hora.','1579871494447-9811cf80d66c'],
['Aroeira','Saudável','$$','Alameda Verde, 37',-6.8958,-38.5562,'Saladas, raízes assadas e pratos vegetarianos com ingredientes da estação.','1547592180-85f173990554'],
['Doce Morena','Doces','$','Rua das Amoras, 25',-6.8827,-38.559,'Sobremesas com frutas, compotas e doces de leite.','1488477181946-6428a0291777'],
['Cantina Oliva','Massas','$$$','Av. das Oliveiras, 80',-6.896,-38.569,'Massas frescas feitas na cozinha da casa todos os dias.','1473093295043-cdd812d0e601']
]
export const seed=examples.map(([name,category,price,address,lat,lng,description,photo],i)=>({
 ...validate({name,category,price,address,lat,lng,description}), _id:'exemplo-'+i, owner:'catalogo',example:true,photo:'https://images.unsplash.com/photo-'+photo+'?w=640&q=80'
}))
